use crate::commands::State;

use kopek_base::Amount;
use kopek_base::calendar::{Calendar, now_secs};
use kopek_model::Envelope;
use kopek_model::StoreId;
use kopek_model::{Store, StoreKind};
use kopek_money::portfolio;
use kopek_money::portfolio::{StoreOverview, StoreTreeNode};
use kopek_money::store_change::{
    AttachToBankInput, StoreChangeInput, StoreChangePlan, UndoStoreChangeInput,
};
use kopek_money::store_links::StoreLink;
use kopek_planning::envelopes as envelope_reads;
use kopek_planning::envelopes::{EnvelopeDraft, EnvelopeView};
use kopek_usecases::ipc_contract::{
    CreateRentedHomeInput, CreateStoreInput, FundEnvelopeInput, FundGoalInput, MoveEnvelopeInput,
    MoveStoreInput, RentedHome, UpdateEnvelopeInput, UpdateStoreInput, VehicleMileageInput,
    VehicleServiceDoneInput, VehicleServiceRecordInput, WalletCatalog,
};
use kopek_usecases::service::StoreExtras;
use kopek_usecases::usecases::household::{envelopes, rented_home, vehicle};
use kopek_usecases::usecases::money::rebase::{rebase_envelope_input, rebase_store_input};
use kopek_usecases::usecases::money::stores::StoreMoveTargets;
use kopek_usecases::usecases::money::{property_purchase, store_change, stores, valuation};

use crate::commands::AppState;
use crate::commands::app_settings::current_zone;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// What every wallet kind allows (sub-account types, limits, exchanges).
/// Pure: needs no vault.
#[tauri::command]
pub async fn get_wallet_catalog() -> Result<WalletCatalog, IpcError> {
    Ok(WalletCatalog::build())
}

#[tauri::command]
pub async fn list_stores(state: State<'_, AppState>) -> Result<Vec<Store>, IpcError> {
    with_vault(&state, |vault| Ok(vault.doc.stores.clone()))
}

#[tauri::command]
pub async fn create_store(
    input: CreateStoreInput,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    let extras = StoreExtras {
        purpose: input.purpose,
        liability: input.liability,
        contact_id: input.contact_id,
        sub_type: input.sub_type,
        binding: input.binding,
        custody: input.custody,
        property: input.property,
        secured_by: input.secured_by,
        provider: input.provider,
        opening: input.opening,
        margin: input.margin,
        currency: input.currency,
    };
    with_vault_mut(&state, |vault| match input.card {
        // Q94: a property with a purchase price gets its purchase operation.
        _ if input.kind == StoreKind::Property && input.parent_id.is_none() => {
            property_purchase::create_property_with_purchase(
                vault,
                (&input.name, &input.color, &input.note),
                extras,
                input.purchase_from,
            )
        }
        Some(card) if input.kind == StoreKind::Bank && input.parent_id.is_none() => {
            stores::create_bank_with_card(
                vault,
                &input.name,
                &input.color,
                &input.note,
                extras,
                card,
            )
        }
        _ => stores::create_store_with(
            vault,
            &input.name,
            input.kind,
            &input.color,
            &input.note,
            input.parent_id,
            extras,
        ),
    })
}

/// A rented home with its rent (owner 07.12): both are created or neither.
#[tauri::command]
pub async fn create_rented_home(
    input: CreateRentedHomeInput,
    state: State<'_, AppState>,
) -> Result<RentedHome, IpcError> {
    let CreateRentedHomeInput { store, rent } = input;
    let extras = StoreExtras {
        purpose: store.purpose,
        contact_id: store.contact_id,
        property: store.property,
        currency: store.currency,
        ..StoreExtras::default()
    };
    with_vault_mut(&state, |vault| {
        let made = rented_home::create_rented_home(
            vault,
            (&store.name, &store.color, &store.note),
            extras,
            rent.into(),
        )?;
        Ok(RentedHome {
            store: made.store,
            rent: made.rent,
        })
    })
}

#[tauri::command]
pub async fn update_store(
    input: UpdateStoreInput,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        let input = rebase_store_input(&vault.doc, input)?;
        stores::update_store(
            vault,
            &input.id,
            &input.name,
            &input.color,
            &input.note,
            StoreExtras {
                purpose: input.purpose,
                liability: input.liability,
                contact_id: input.contact_id,
                sub_type: None,
                binding: input.binding,
                custody: input.custody,
                property: input.property,
                secured_by: input.secured_by,
                provider: input.provider,
                opening: None,
                margin: None,
                currency: None,
            },
        )
    })
}

/// The wallet tree with own and rolled-up values (sidebar, wallets page).
#[tauri::command]
pub async fn get_store_tree(state: State<'_, AppState>) -> Result<Vec<StoreTreeNode>, IpcError> {
    with_vault(&state, |vault| Ok(portfolio::store_tree(&vault.books())))
}

#[tauri::command]
pub async fn move_store(
    input: MoveStoreInput,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        stores::move_store(vault, &input.id, input.parent_id.as_deref())
    })
}

/// Where a sub-account may be moved to.
#[tauri::command]
pub async fn store_move_targets(
    id: String,
    state: State<'_, AppState>,
) -> Result<StoreMoveTargets, IpcError> {
    with_vault(&state, |vault| stores::store_move_targets(vault, &id))
}

#[tauri::command]
pub async fn archive_store(
    id: String,
    archived: bool,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| stores::archive_store(vault, &id, archived))
}

/// Q61: a parent's own balance off (`group_only`: only a group of its
/// sub-accounts) or back on. Off only with nothing of its own in any asset.
#[tauri::command]
pub async fn set_store_group_only(
    id: String,
    group_only: bool,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        stores::set_store_group_only(vault, &id, group_only)
    })
}

/// Q72: the currency the account is kept in; `None` or blank clears it.
#[tauri::command]
pub async fn set_store_currency(
    id: String,
    currency: Option<String>,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        stores::set_store_currency(vault, &id, currency.as_deref())
    })
}

/// What still holds a wallet: the records the delete dialog lists. Empty = the delete passes.
#[tauri::command]
pub async fn get_store_links(
    id: String,
    state: State<'_, AppState>,
) -> Result<Vec<StoreLink>, IpcError> {
    with_vault(&state, |vault| stores::store_links(vault, &id))
}

/// Returns the token `undo_store_change` takes to bring the wallet and what went with it back.
#[tauri::command]
pub async fn delete_store(id: String, state: State<'_, AppState>) -> Result<String, IpcError> {
    with_vault_mut(&state, |vault| stores::delete_store(vault, &id))
}

/// One round trip for the whole wallet page header: store card, totals,
/// positions and realized PnL. `include_children` (default on) widens PnL and
/// transaction stats to the subtree.
#[tauri::command]
pub async fn get_store_overview(
    store_id: String,
    include_children: Option<bool>,
    state: State<'_, AppState>,
) -> Result<StoreOverview, IpcError> {
    with_vault(&state, |vault| {
        portfolio::store_overview(&vault.books(), &store_id, include_children.unwrap_or(true))
    })
}

// -- envelopes ---------------------------------------------------------------

/// Envelopes of one store, or of every store when `store_id` is absent.
#[tauri::command]
pub async fn list_envelopes(
    store_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<EnvelopeView>, IpcError> {
    with_vault(&state, |vault| {
        Ok(envelope_reads::envelopes(
            &vault.doc,
            store_id.map(StoreId::from),
        ))
    })
}

#[tauri::command]
pub async fn create_envelope(
    input: EnvelopeDraft,
    state: State<'_, AppState>,
) -> Result<Envelope, IpcError> {
    with_vault_mut(&state, |vault| envelopes::create_envelope(vault, input))
}

#[tauri::command]
pub async fn update_envelope(
    input: UpdateEnvelopeInput,
    state: State<'_, AppState>,
) -> Result<Envelope, IpcError> {
    with_vault_mut(&state, |vault| {
        let input = rebase_envelope_input(&vault.doc, input)?;
        envelopes::update_envelope(vault, &input.id, input.draft)
    })
}

/// Earmark more (`amount > 0`) or release (`amount < 0`).
#[tauri::command]
pub async fn fund_envelope(
    input: FundEnvelopeInput,
    state: State<'_, AppState>,
) -> Result<Envelope, IpcError> {
    with_vault_mut(&state, |vault| {
        envelopes::fund_envelope(vault, &input.id, input.amount)
    })
}

/// Earmark up to `amount` for a goal in a wallet; returns what was taken.
#[tauri::command]
pub async fn fund_goal(
    input: FundGoalInput,
    state: State<'_, AppState>,
) -> Result<Amount, IpcError> {
    with_vault_mut(&state, |vault| {
        envelopes::fund_goal_in(
            vault,
            &input.goal_id,
            &StoreId::from(input.store_id),
            input.amount,
            input.currency.as_deref(),
        )
    })
}

/// «Вернуть из цели»: release up to `amount` of what the goal holds in a
/// wallet back to its free money; returns what was released.
#[tauri::command]
pub async fn withdraw_goal(
    input: FundGoalInput,
    state: State<'_, AppState>,
) -> Result<Amount, IpcError> {
    with_vault_mut(&state, |vault| {
        envelopes::withdraw_from_goal_in(
            vault,
            &input.goal_id,
            &StoreId::from(input.store_id),
            input.amount,
            input.currency.as_deref(),
        )
    })
}

#[tauri::command]
pub async fn move_between_envelopes(
    input: MoveEnvelopeInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        envelopes::move_between_envelopes(vault, &input.from, &input.to, input.amount)
    })
}

#[tauri::command]
pub async fn delete_envelope(id: String, state: State<'_, AppState>) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| envelopes::delete_envelope(vault, &id))
}

/// What changing a wallet's kind, moving, detaching or merging an account
/// would do: what moves along, what is split off, which operations would no
/// longer fit. Writes nothing.
#[tauri::command]
pub async fn plan_store_change(
    input: StoreChangeInput,
    state: State<'_, AppState>,
) -> Result<StoreChangePlan, IpcError> {
    with_vault(&state, |vault| {
        Ok(store_change::plan_store_change(vault, &input))
    })
}

/// Make that change: refused while the plan has an error or a conflict. The
/// vault file is copied to `.bak` first.
/// «Перенести в банк» (owner 07.12): a top-level bank account that is a deposit goes under a bank.
#[tauri::command]
pub async fn attach_store_to_bank(
    input: AttachToBankInput,
    state: State<'_, AppState>,
) -> Result<store_change::AttachedToBank, IpcError> {
    with_vault_mut(&state, |vault| store_change::attach_to_bank(vault, &input))
}

#[tauri::command]
pub async fn apply_store_change(
    input: StoreChangeInput,
    state: State<'_, AppState>,
) -> Result<StoreChangePlan, IpcError> {
    with_vault_mut(&state, |vault| {
        store_change::apply_store_change(vault, &input)
    })
}

/// Undo the last applied store change by its token: refused once the accounts
/// changed after it. The vault file is copied to `.bak` first.
#[tauri::command]
pub async fn undo_store_change(
    input: UndoStoreChangeInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        store_change::undo_store_change(vault, &input.token)
    })
}

// -- cars ---------------------------------------------------------------------------

/// The odometer of a car, read today.
#[tauri::command]
pub async fn vehicle_update_mileage(
    input: VehicleMileageInput,
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    let today = Calendar::new(&current_zone(&app)).date_of(now_secs());
    with_vault_mut(&state, |vault| {
        vehicle::vehicle_update_mileage(vault, &StoreId::from(input.store_id), input.km, today)
    })
}

/// A car's service done: the next one moves by its intervals.
#[tauri::command]
pub async fn vehicle_service_done(
    input: VehicleServiceDoneInput,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    let date = chrono::NaiveDate::parse_from_str(&input.date, "%Y-%m-%d")
        .map_err(|_| IpcError::from(kopek_base::Error::InvalidInput("date".into())))?;
    with_vault_mut(&state, |vault| {
        vehicle::vehicle_service_done(vault, &StoreId::from(input.store_id), date, input.km)
    })
}

/// «Записать» of the service sheet (ADR 09): an entry with its price and payment joins the car's log.
#[tauri::command]
pub async fn vehicle_service_record(
    input: VehicleServiceRecordInput,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    let date = chrono::NaiveDate::parse_from_str(&input.date, "%Y-%m-%d")
        .map_err(|_| IpcError::from(kopek_base::Error::InvalidInput("date".into())))?;
    let service = kopek_usecases::household::vehicle::NewService {
        id: uuid::Uuid::new_v4().to_string(),
        amount: input.amount,
        currency: input.currency,
        work: input.work,
        transaction_id: input.transaction_id,
        remind: input.remind,
    };
    with_vault_mut(&state, |vault| {
        vehicle::vehicle_service_record(
            vault,
            &StoreId::from(input.store_id),
            date,
            input.km,
            service,
        )
    })
}

/// The ОСАГО with its price (ADR 09); `null` clears it.
#[tauri::command]
pub async fn vehicle_set_osago(
    store_id: String,
    osago: Option<kopek_model::Osago>,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        vehicle::vehicle_set_osago(vault, &StoreId::from(store_id), osago)
    })
}

/// The undo of «Записать» and of the ОСАГО sheet: the car's info as it was.
#[tauri::command]
pub async fn vehicle_restore_car(
    store_id: String,
    car: kopek_model::CarInfo,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        vehicle::vehicle_restore_car(vault, &StoreId::from(store_id), car)
    })
}

/// What owning the car costs per month and per km, and the month's fuel (ADR 09).
#[tauri::command]
pub async fn vehicle_costs(
    store_id: String,
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<kopek_usecases::household::vehicle::CarCosts, IpcError> {
    let today = Calendar::new(&current_zone(&app)).date_of(now_secs());
    with_vault(&state, |vault| {
        vehicle::vehicle_costs(vault, &StoreId::from(store_id), today)
    })
}

/// Set or switch off the automatic revaluation of a property.
#[tauri::command]
pub async fn property_set_revalue(
    store_id: String,
    rule: Option<kopek_model::RevalueRule>,
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    let zone = current_zone(&app);
    with_vault_mut(&state, |vault| {
        valuation::set_revalue_rule(vault, &StoreId::from(store_id), rule, &zone)
    })
}

ipc_commands!(stores_commands, STORES_NAMES, commands::stores: [get_wallet_catalog, list_stores, create_store, create_rented_home, update_store, get_store_tree, move_store, store_move_targets, archive_store, set_store_group_only, set_store_currency, get_store_links, delete_store, get_store_overview, list_envelopes, create_envelope, update_envelope, fund_envelope, fund_goal, withdraw_goal, move_between_envelopes, delete_envelope, plan_store_change, apply_store_change, attach_store_to_bank, undo_store_change, vehicle_update_mileage, vehicle_service_done, vehicle_service_record, vehicle_set_osago, vehicle_restore_car, vehicle_costs, property_set_revalue]);
