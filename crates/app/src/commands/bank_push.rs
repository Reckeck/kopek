//! Bank notifications: the access, the switches and the inbox (spec bank-push).
//!
//! The phone keeps what it captured in a sealed queue (`tauri-plugin-bankpush`); [`collect_bank_push`] moves it
//! into the open vault. A queue record is deleted only after the vault is on disk.

use kopek_base::Error;
use kopek_model::{BankItemState, BankPushSettings, Transaction};
use kopek_usecases::ipc_contract::{
    AttachBankItemInput, BankInboxEntry, BankInboxOutput, BankItemInput, BankPushBank,
    BankPushState, CollectBankPushOutput, ConfirmBankItemInput, ReopenBankItemInput,
    SetBankCardInput, SetBankPushInput,
};
use kopek_usecases::usecases::money::rates;
use kopek_usecases::usecases::money::transactions::CreationRules;
use kopek_usecases::usecases::{bank_push, bank_rules};
use tauri::{AppHandle, State};

use super::enrichment::enrich_in_background;
use super::{with_vault, with_vault_mut};
use crate::commands::AppState;
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// The phone's side. On other systems there is nothing to read and nothing to switch.
#[cfg(target_os = "android")]
pub(super) mod phone {
    use kopek_usecases::ipc_contract::BankApp;
    use kopek_usecases::usecases::bank_push::Captured;
    use tauri::AppHandle;
    use tauri_plugin_bankpush::BankPushExt;

    pub(in crate::commands) use tauri_plugin_bankpush::{Access, Notice};

    pub(in crate::commands) const SUPPORTED: bool = true;

    pub(in crate::commands) fn state(app: &AppHandle) -> Result<Access, String> {
        app.bank_push().state()
    }

    pub(in crate::commands) fn open_settings(app: &AppHandle) -> Result<(), String> {
        app.bank_push().open_settings()
    }

    pub(in crate::commands) fn allow(
        app: &AppHandle,
        packages: Vec<String>,
        notice: Option<Notice>,
    ) -> Result<(), String> {
        app.bank_push().allow(packages, notice)
    }

    pub(in crate::commands) fn refresh(app: &AppHandle) -> Result<(), String> {
        app.bank_push().refresh()
    }

    pub(in crate::commands) fn apps(app: &AppHandle) -> Result<Vec<BankApp>, String> {
        let apps = app.bank_push().apps()?;
        Ok(apps
            .into_iter()
            .map(|app| BankApp {
                package: app.package,
                name: app.name,
                notifies: app.notifies,
            })
            .collect())
    }

    /// What waits, with the names [`remove`] takes.
    pub(in crate::commands) fn read(
        app: &AppHandle,
    ) -> Result<(Vec<String>, Vec<Captured>), String> {
        Ok(app
            .bank_push()
            .read()?
            .into_iter()
            .map(|record| {
                let captured = Captured {
                    package: record.package,
                    key: record.key,
                    posted_ms: record.posted_ms,
                    capture: kopek_bankpush::Capture {
                        title: record.title,
                        text: record.text,
                        big_text: record.big_text,
                    },
                };
                (record.name, captured)
            })
            .unzip())
    }

    pub(in crate::commands) fn remove(app: &AppHandle, names: Vec<String>) -> Result<(), String> {
        app.bank_push().remove(names)
    }

    pub(in crate::commands) fn clear(app: &AppHandle) -> Result<(), String> {
        app.bank_push().clear()
    }
}

#[cfg(not(target_os = "android"))]
pub(super) mod phone {
    use kopek_usecases::ipc_contract::BankApp;
    use kopek_usecases::usecases::bank_push::Captured;
    use tauri::AppHandle;

    pub(in crate::commands) const SUPPORTED: bool = false;

    #[allow(dead_code, reason = "only the phone shows it")]
    pub(in crate::commands) struct Notice {
        pub(in crate::commands) channel: String,
        pub(in crate::commands) title: String,
        pub(in crate::commands) text: String,
    }

    #[derive(Default)]
    pub(in crate::commands) struct Access {
        pub(in crate::commands) granted: bool,
        pub(in crate::commands) connected: bool,
        pub(in crate::commands) waiting: u32,
        pub(in crate::commands) dropped: u32,
        pub(in crate::commands) last_capture: i64,
    }

    pub(in crate::commands) fn state(_app: &AppHandle) -> Result<Access, String> {
        Ok(Access::default())
    }

    pub(in crate::commands) fn open_settings(_app: &AppHandle) -> Result<(), String> {
        Err("Android only".into())
    }

    pub(in crate::commands) fn allow(
        _app: &AppHandle,
        _packages: Vec<String>,
        _notice: Option<Notice>,
    ) -> Result<(), String> {
        Ok(())
    }

    pub(in crate::commands) fn refresh(_app: &AppHandle) -> Result<(), String> {
        Ok(())
    }

    pub(in crate::commands) fn apps(_app: &AppHandle) -> Result<Vec<BankApp>, String> {
        Ok(Vec::new())
    }

    pub(in crate::commands) fn read(
        _app: &AppHandle,
    ) -> Result<(Vec<String>, Vec<Captured>), String> {
        Ok((Vec::new(), Vec::new()))
    }

    pub(in crate::commands) fn remove(_app: &AppHandle, _names: Vec<String>) -> Result<(), String> {
        Ok(())
    }

    pub(in crate::commands) fn clear(_app: &AppHandle) -> Result<(), String> {
        Ok(())
    }
}

pub(super) fn on_phone<T>(result: Result<T, String>) -> Result<T, IpcError> {
    result.map_err(|reason| IpcError::from(Error::InvalidInput(reason)))
}

/// The words of «something waits for review»: they name no sum, no shop and no card, as a locked screen shows them.
fn review_notice(ru: bool) -> phone::Notice {
    let (channel, title, text) = if ru {
        (
            "Операции из банка",
            "Проверьте операции из банка",
            "Новых уведомлений: {count}",
        )
    } else {
        (
            "Operations from the bank",
            "Review operations from the bank",
            "New notifications: {count}",
        )
    };
    phone::Notice {
        channel: channel.into(),
        title: title.into(),
        text: text.into(),
    }
}

/// Tells the phone which packages to read and whether to remind about it.
fn tell_phone(app: &AppHandle, packages: Vec<String>, notice: bool) -> Result<(), IpcError> {
    let words = notice.then(|| review_notice(crate::scheduler::russian(app)));
    on_phone(phone::allow(app, packages, words))
}

/// Tells the phone what the open vault reads now.
pub(super) fn tell_phone_again(
    app: &AppHandle,
    state: &State<'_, AppState>,
) -> Result<(), IpcError> {
    let (packages, notice) = with_vault::<_, IpcError>(state, |vault| {
        let settings = bank_push::settings(vault);
        let packages = bank_rules::packages_of(&vault.doc, &settings.banks);
        Ok((packages, settings.review_notice))
    })?;
    tell_phone(app, packages, notice)
}

#[tauri::command]
pub async fn bank_push_state(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<BankPushState, IpcError> {
    let (banks, review_notice) = with_vault::<_, IpcError>(&state, |vault| {
        let settings = bank_push::settings(vault);
        let banks = bank_rules::rules_of(&vault.doc)
            .iter()
            .map(|bank| BankPushBank {
                id: bank.bank().into(),
                name: bank.name().into(),
                on: settings.banks.iter().any(|on| on == bank.bank()),
                reads: bank.reads(),
                own: !bank_rules::is_builtin(bank.bank()),
                rules: bank_rules::own_rules(&vault.doc, bank.bank()),
            })
            .collect();
        Ok((banks, settings.review_notice))
    })?;
    let access = on_phone(phone::state(&app))?;
    Ok(BankPushState {
        supported: phone::SUPPORTED,
        granted: access.granted,
        connected: access.connected,
        waiting: access.waiting,
        dropped: access.dropped,
        last_capture: (access.last_capture > 0)
            .then(|| kopek_model::unix_to_iso(access.last_capture / 1000)),
        banks,
        review_notice,
    })
}

/// Which banks are read. The phone learns it first: a bank switched off must stop being read even when the
/// vault cannot be saved.
#[tauri::command]
pub async fn set_bank_push(
    input: SetBankPushInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    let packages = with_vault::<_, IpcError>(&state, |vault| {
        Ok(bank_rules::packages_of(&vault.doc, &input.banks))
    })?;
    tell_phone(&app, packages, input.review_notice)?;
    with_vault_mut(&state, |vault| {
        bank_push::set_settings(
            vault,
            BankPushSettings {
                banks: input.banks,
                review_notice: input.review_notice,
            },
        )
    })
}

/// The system page where the user gives the access; no app can give it to itself.
#[tauri::command]
pub async fn open_bank_push_settings(app: AppHandle) -> Result<(), IpcError> {
    on_phone(phone::open_settings(&app))
}

/// Moves what the phone captured into the open vault. A vault with no bank switched on takes nothing, so
/// the sandbox and a second vault do not eat the notifications of the first.
#[tauri::command]
pub async fn collect_bank_push(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<CollectBankPushOutput, IpcError> {
    let banks =
        with_vault::<_, IpcError>(&state, |vault| Ok(bank_push::settings(vault).banks.clone()))?;
    if banks.is_empty() {
        return Ok(CollectBankPushOutput::default());
    }
    tell_phone_again(&app, &state)?;
    on_phone(phone::refresh(&app))?;
    let (names, captured) = on_phone(phone::read(&app))?;
    let report = with_vault_mut::<_, IpcError>(&state, |vault| {
        // The vault may have changed hands while the phone answered.
        if bank_push::settings(vault).banks != banks {
            return Err(Error::InvalidInput("the open vault changed".into()));
        }
        let now_ms = kopek_model::iso_to_millis(&kopek_model::now_iso());
        let rules = bank_rules::rules_of(&vault.doc);
        let report = bank_push::ingest(vault, &captured, &rules, now_ms)?;
        if !names.is_empty() {
            vault.persist_now()?;
        }
        Ok(report)
    })?;
    if !names.is_empty() {
        on_phone(phone::remove(&app, names))?;
    }
    Ok(CollectBankPushOutput {
        added: report.added + report.unparsed,
    })
}

#[tauri::command]
pub async fn list_bank_inbox(state: State<'_, AppState>) -> Result<BankInboxOutput, IpcError> {
    with_vault(&state, |vault| {
        let banks = bank_rules::rules_of(&vault.doc);
        Ok(BankInboxOutput {
            entries: bank_push::inbox(vault)
                .into_iter()
                .map(|item| BankInboxEntry {
                    bank_name: banks
                        .iter()
                        .find(|bank| bank.bank() == item.bank)
                        .map_or_else(|| item.bank.clone(), |bank| bank.name().into()),
                    store_id: bank_push::account_of(&vault.doc, &item).map(Into::into),
                    categories: bank_push::usual_categories(&vault.doc, &item),
                    recorded: (item.state == BankItemState::Pending)
                        .then(|| bank_push::recorded(&vault.doc, &item).cloned())
                        .flatten(),
                    item,
                })
                .collect(),
            cards: vault.doc.bank_cards.clone(),
        })
    })
}

/// Books the operation the user confirmed, by the rules of every other new operation.
#[tauri::command]
pub async fn confirm_bank_item(
    input: ConfirmBankItemInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Transaction, IpcError> {
    let ConfirmBankItemInput {
        id,
        mut transaction,
    } = input;
    let booked = with_vault_mut::<_, IpcError>(&state, |vault| {
        rates::resolve_input_price(vault, &mut transaction)?;
        let rules = CreationRules {
            no_period_rule: transaction.common().no_period_rule,
            ..CreationRules::default()
        };
        bank_push::confirm(
            vault,
            &id,
            transaction.to_transaction(),
            transaction.property_id().as_deref(),
            &rules,
        )
    })?;
    enrich_in_background(&app, booked.meta().id.clone());
    Ok(booked)
}

/// Closes an item with an operation that is already in the vault.
#[tauri::command]
pub async fn attach_bank_item(
    input: AttachBankItemInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        bank_push::attach(vault, &input.id, &input.tx_id)
    })
}

#[tauri::command]
pub async fn ignore_bank_item(
    input: BankItemInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| bank_push::ignore(vault, &input.id))
}

/// Undo of an ignored or linked item, and of a confirmed one once its operation is deleted.
#[tauri::command]
pub async fn reopen_bank_item(
    input: ReopenBankItemInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        bank_push::reopen(vault, &input.id, input.text, input.detach)
    })
}

#[tauri::command]
pub async fn set_bank_card(
    input: SetBankCardInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        bank_push::set_card(vault, &input.bank, &input.mask, input.store_id.as_deref())
    })
}

/// Deletes what notifications brought, on the phone and in the vault. Booked operations stay.
#[tauri::command]
pub async fn wipe_bank_push(app: AppHandle, state: State<'_, AppState>) -> Result<(), IpcError> {
    on_phone(phone::clear(&app))?;
    with_vault_mut(&state, bank_push::wipe)
}

ipc_commands!(bank_push_commands, BANK_PUSH_NAMES, commands::bank_push: [bank_push_state, set_bank_push, open_bank_push_settings, collect_bank_push, list_bank_inbox, confirm_bank_item, attach_bank_item, ignore_bank_item, reopen_bank_item, set_bank_card, wipe_bank_push]);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_review_notice_tells_a_count_and_nothing_else() {
        for ru in [true, false] {
            let notice = review_notice(ru);
            assert!(notice.text.ends_with("{count}"));
            let words = format!("{}{}{}", notice.channel, notice.title, notice.text);
            assert!(!words.contains(char::is_numeric));
        }
    }
}
