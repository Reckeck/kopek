//! Personal taxes (redesign v3.5, ADR 07, v35-q7): the year's realised crypto gain on personal accounts, in the tax
//! currency, and the movement of every foreign account (`Store.country` other than `TaxSettings.country`).

use std::collections::{BTreeMap, HashSet};

use chrono::{Datelike, NaiveDate};

use crate::ipc_contract::PersonalTaxView;
use crate::model::notify::NoticeRecord;
use crate::money::portfolio::realized_pnl_filtered;
use crate::money::rates::convert_at;
use crate::service::Session;
use kopek_base::Amount;
use kopek_reports::taxes::personal::{
    AccountMove, ClosedTrade, ForeignAccountYear, account_year, crypto_gain, foreign_report_notice,
};

use super::board::TAX_CURRENCY;

fn day_of(stamp: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(stamp.get(..10)?, "%Y-%m-%d").ok()
}

/// The closed trades of the personal accounts in the tax currency at the trade's date: proceeds, cost and the sale's
/// fee, or the proceeds alone when the cost is unknown. A leg no rate converts is left out.
fn closed_trades(vault: &Session) -> Vec<ClosedTrade> {
    let books = vault.books();
    let base = books.base_and_fx().0.to_string();
    let personal: HashSet<String> = vault
        .doc
        .stores
        .iter()
        .filter(|store| !store.business)
        .map(|store| store.id.clone())
        .collect();
    let names: BTreeMap<&str, &str> = vault
        .doc
        .stores
        .iter()
        .map(|store| (store.id.as_str(), store.name.as_str()))
        .collect();
    let pnl = realized_pnl_filtered(&books, Some(&personal));
    let known = pnl.legs.iter().map(|leg| (leg, true));
    let unknown = pnl.uncosted.iter().map(|leg| (leg, false));
    known
        .chain(unknown)
        .filter_map(|(leg, cost_known)| {
            let tax = |amount: Amount| convert_at(&books, amount, &base, TAX_CURRENCY, &leg.ts);
            Some(ClosedTrade {
                date: day_of(&leg.ts)?,
                store: names.get(leg.store_id.as_str())?.to_string(),
                asset: leg.asset_key.clone(),
                quantity: leg.quantity,
                proceeds: tax(leg.proceeds_base)?,
                cost: tax(leg.cost_base)?,
                fee: tax(leg.fee_base)?,
                cost_known,
            })
        })
        .collect()
}

/// Every foreign account and asset with its movement in `year`, to `to`.
pub fn foreign_accounts(vault: &Session, year: i32, to: NaiveDate) -> Vec<ForeignAccountYear> {
    let home = vault.doc.taxes.country.as_str();
    let foreign: BTreeMap<&str, (&str, &str)> = vault
        .doc
        .stores
        .iter()
        .filter_map(|store| {
            let country = store.country.as_deref()?;
            (!country.eq_ignore_ascii_case(home))
                .then_some((store.id.as_str(), (store.name.as_str(), country)))
        })
        .collect();
    let mut moves: BTreeMap<(String, String), Vec<AccountMove>> = BTreeMap::new();
    for tx in &vault.doc.transactions {
        let Some(date) = day_of(&tx.meta().timestamp) else {
            continue;
        };
        for leg in tx.legs() {
            if foreign.contains_key(leg.store_id.as_str()) {
                moves
                    .entry((leg.store_id.clone(), leg.asset.symbol.to_uppercase()))
                    .or_default()
                    .push(AccountMove {
                        date,
                        amount: leg.amount,
                    });
            }
        }
    }
    moves
        .into_iter()
        .filter_map(|((store_id, asset), list)| {
            let (start, incoming, outgoing, end) = account_year(&list, year, to);
            if start.is_zero() && incoming.is_zero() && outgoing.is_zero() {
                return None;
            }
            let (name, country) = foreign.get(store_id.as_str())?;
            Some(ForeignAccountYear {
                name: (*name).to_string(),
                country: (*country).to_string(),
                store_id,
                asset,
                start,
                incoming,
                outgoing,
                end,
            })
        })
        .collect()
}

/// `get_personal_taxes`.
pub fn get_personal_taxes(vault: &Session, year: Option<i32>, today: NaiveDate) -> PersonalTaxView {
    let year = year.unwrap_or(today.year());
    let settings = &vault.doc.taxes;
    let to = NaiveDate::from_ymd_opt(year, 12, 31).map_or(today, |end| end.min(today));
    PersonalTaxView {
        year,
        currency: TAX_CURRENCY.into(),
        crypto: crypto_gain(&closed_trades(vault), year, settings.personal.crypto_rate),
        foreign: foreign_accounts(vault, year, to),
        foreign_due: settings.year(year).foreign_report_due.in_year(year),
    }
}

/// The past year's foreign-account report reminder: the personal «Зарубежные счета» switch on (it names the date,
/// board «Taxes setup — personal») and a foreign account; the business block need not be on.
pub fn foreign_notice(
    vault: &Session,
    today: NaiveDate,
    ru: bool,
    delivered_at: &str,
) -> Option<NoticeRecord> {
    let settings = &vault.doc.taxes;
    if !settings.personal.foreign_accounts {
        return None;
    }
    let year = today.year() - 1;
    let end = NaiveDate::from_ymd_opt(year, 12, 31)?;
    if foreign_accounts(vault, year, end).is_empty() {
        return None;
    }
    let due = settings.year(year).foreign_report_due.in_year(year);
    let due = NaiveDate::parse_from_str(&due, "%Y-%m-%d").ok()?;
    foreign_report_notice(due, year, today, ru, delivered_at)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ipc_contract::UpdateTaxSettingsInput;
    use crate::service::test_support::*;
    use crate::usecases::money::transactions::add_transaction;
    use crate::usecases::taxes::business::set_store_country;
    use crate::usecases::taxes::settings::update_tax_settings;
    use kopek_model::{StoreKind, Transaction};

    fn usdt_income(store: &str, raw: &str, stamp: &str) -> Transaction {
        let mut tx = income(store, raw, "salary");
        at(&mut tx, stamp);
        if let Transaction::Topup(inner) = &mut tx {
            inner.asset.symbol = "USDT".into();
        }
        tx
    }

    #[test]
    fn foreign_accounts_movement_and_the_report_reminder() {
        let (_dir, mut vault) = empty_vault();
        let bybit = store(&mut vault, "Bybit", StoreKind::Exchange, None);
        let home = store(&mut vault, "Т-Банк", StoreKind::Bank, None);
        assert!(
            set_store_country(&mut vault, &bybit, Some("uae".into())).is_err(),
            "two letters"
        );
        set_store_country(&mut vault, &bybit, Some("ae".into())).unwrap();
        set_store_country(&mut vault, &home, Some("RU".into())).unwrap();
        add_transaction(
            &mut vault,
            usdt_income(&bybit, "1420", "2024-06-01T10:00:00Z"),
        )
        .unwrap();
        add_transaction(
            &mut vault,
            usdt_income(&bybit, "3100", "2025-02-01T10:00:00Z"),
        )
        .unwrap();
        add_transaction(&mut vault, usdt_income(&home, "50", "2025-02-01T10:00:00Z")).unwrap();

        let today = NaiveDate::from_ymd_opt(2026, 5, 25).unwrap();
        let view = get_personal_taxes(&vault, Some(2025), today);
        assert_eq!(view.foreign.len(), 1, "a store at home is not foreign");
        let account = &view.foreign[0];
        assert_eq!(
            (account.country.as_str(), account.asset.as_str()),
            ("AE", "USDT")
        );
        assert_eq!(
            (account.start, account.end),
            (Amount::from(1420), Amount::from(4520))
        );
        assert_eq!(view.foreign_due, "2026-06-01");
        assert_eq!(view.crypto.tax, None, "no rate, no tax");

        assert!(
            foreign_notice(&vault, today, true, "now").is_none(),
            "taxes off"
        );
        update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                personal: Some(kopek_model::PersonalTaxes {
                    foreign_accounts: true,
                    ..Default::default()
                }),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        assert!(foreign_notice(&vault, today, true, "now").is_some());
    }

    fn rub_per_dollar(vault: &mut Session) {
        vault.doc.fx_cache.push(kopek_model::FxPoint {
            currency: "rub".into(),
            per_usd: Amount::from(100),
            ts: "2000-01-01T00:00:00Z".into(),
            source: "test".into(),
        });
    }

    fn sale_with_fee(
        store: &str,
        quantity: &str,
        proceeds: &str,
        price: &str,
        fee: &str,
    ) -> Transaction {
        let mut tx = sell_btc(store, quantity, proceeds, price);
        if let Transaction::TradeSpot(inner) = &mut tx {
            inner.fee = fee_usd(fee);
        }
        tx
    }

    #[test]
    fn personal_taxes_crypto_rows_cost_fee_and_unknown_cost() {
        let (_dir, mut vault) = empty_vault();
        rub_per_dollar(&mut vault);
        let hot = store(&mut vault, "Hot", StoreKind::Exchange, None);
        let cold = store(&mut vault, "Cold", StoreKind::Exchange, None);
        let shop = store(&mut vault, "Shop", StoreKind::Exchange, None);
        crate::usecases::taxes::business::set_store_business(&mut vault, &shop, true).unwrap();
        for (target, price) in [(&hot, "20000"), (&cold, "0"), (&shop, "20000")] {
            let mut buy = income_of(target, btc(), "2", price, "buy");
            at(&mut buy, "2026-01-01T00:00:00Z");
            add_transaction(&mut vault, buy).unwrap();
        }
        let mut sold = sale_with_fee(&hot, "1", "30000", "30000", "10");
        at(&mut sold, "2026-03-01T00:00:00Z");
        add_transaction(&mut vault, sold).unwrap();
        let mut blind = sale_with_fee(&cold, "1", "30000", "30000", "0");
        at(&mut blind, "2026-04-01T00:00:00Z");
        add_transaction(&mut vault, blind).unwrap();
        let mut business = sale_with_fee(&shop, "1", "30000", "30000", "0");
        at(&mut business, "2026-05-01T00:00:00Z");
        add_transaction(&mut vault, business).unwrap();

        let today = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        let crypto = get_personal_taxes(&vault, Some(2026), today).crypto;
        assert_eq!(crypto.trades, 2, "the business store is not personal");
        let row = &crypto.rows[0];
        assert_eq!(
            (row.date.as_str(), row.store.as_str()),
            ("2026-03-01", "Hot")
        );
        assert_eq!(
            (row.proceeds, row.cost, row.fee, row.gain),
            (
                Amount::from(3_000_000),
                Amount::from(2_000_000),
                Amount::from(1000),
                Amount::from(999_000)
            ),
            "tax currency at the day's rate, the fee off the gain"
        );
        let blind = &crypto.rows[1];
        assert!(!blind.cost_known, "no cost known, flagged");
        assert_eq!(
            (blind.proceeds, blind.gain),
            (Amount::from(3_000_000), Amount::ZERO)
        );
        assert_eq!(
            (crypto.gain, crypto.unknown_cost),
            (Amount::from(999_000), 1)
        );
        assert_eq!(crypto.by_asset.len(), 1);
    }
}
