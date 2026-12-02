//! Personal taxes (redesign v3.5, ADR 07, v35-q7): the year's realised crypto gain on personal accounts, in the tax
//! currency, and the movement of every foreign account (`Store.country` other than `TaxSettings.country`).

use std::collections::{BTreeMap, HashSet};

use chrono::{Datelike, NaiveDate};

use crate::ipc_contract::PersonalTaxView;
use crate::model::notify::NoticeRecord;
use crate::money::portfolio::realized_pnl_by;
use crate::money::rates::convert_at;
use crate::service::Session;
use kopek_base::Amount;
use kopek_model::CryptoMethod;
use kopek_reports::taxes::personal::{
    AccountMove, ClosedTrade, ForeignAccountYear, account_year, crypto_gain, foreign_report_notice,
};

use super::board::TAX_CURRENCY;

fn day_of(stamp: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(stamp.get(..10)?, "%Y-%m-%d").ok()
}

/// The closed trades of the personal accounts in the tax currency at the trade's date: proceeds, cost and the sale's
/// fee, or the proceeds alone when the cost is unknown. A leg no rate converts is left out.
fn closed_trades(vault: &Session, method: CryptoMethod) -> Vec<ClosedTrade> {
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
    let pnl = realized_pnl_by(&books, Some(&personal), method);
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
    let method = settings.personal.crypto_method;
    let to = NaiveDate::from_ymd_opt(year, 12, 31).map_or(today, |end| end.min(today));
    PersonalTaxView {
        year,
        currency: TAX_CURRENCY.into(),
        crypto: crypto_gain(
            &closed_trades(vault, method),
            year,
            settings.personal.crypto_rate,
            method,
        ),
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
        vault.doc.taxes.personal.crypto_method = CryptoMethod::AverageCost;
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

    fn two_lots_and_a_sale(
        vault: &mut Session,
        method: CryptoMethod,
    ) -> kopek_reports::taxes::personal::CryptoGain {
        rub_per_dollar(vault);
        vault.doc.taxes.personal.crypto_method = method;
        let hot = store(vault, "Hot", StoreKind::Exchange, None);
        for (price, stamp) in [
            ("30000", "2026-01-01T00:00:00Z"),
            ("50000", "2026-02-01T00:00:00Z"),
        ] {
            let mut buy = income_of(&hot, btc(), "1", price, "buy");
            at(&mut buy, stamp);
            add_transaction(vault, buy).unwrap();
        }
        let mut sold = sale_with_fee(&hot, "1", "60000", "60000", "10");
        at(&mut sold, "2026-03-01T00:00:00Z");
        add_transaction(vault, sold).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        get_personal_taxes(vault, Some(2026), today).crypto
    }

    #[test]
    fn personal_taxes_fifo_is_the_default_and_sells_the_oldest_lot_first() {
        let (_dir, mut vault) = empty_vault();
        assert_eq!(vault.doc.taxes.personal.crypto_method, CryptoMethod::Fifo);
        let fifo = two_lots_and_a_sale(&mut vault, CryptoMethod::Fifo);
        assert_eq!(fifo.method, "fifo");
        assert_eq!(
            (fifo.rows[0].cost, fifo.rows[0].gain),
            (Amount::from(3_000_000), Amount::from(2_999_000)),
            "buy 1 at 3M, buy 1 at 5M, sell 1 at 6M: the 3M lot goes, the fee comes off"
        );
    }

    #[test]
    fn personal_taxes_average_cost_takes_the_mean_of_the_lots() {
        let (_dir, mut vault) = empty_vault();
        let average = two_lots_and_a_sale(&mut vault, CryptoMethod::AverageCost);
        assert_eq!(average.method, "average_cost");
        assert_eq!(
            (average.rows[0].cost, average.rows[0].gain),
            (Amount::from(4_000_000), Amount::from(1_999_000))
        );
    }

    #[test]
    fn personal_taxes_fifo_pools_the_lots_of_all_personal_accounts_and_ignores_the_business_one() {
        let (_dir, mut vault) = empty_vault();
        rub_per_dollar(&mut vault);
        let hot = store(&mut vault, "Hot", StoreKind::Exchange, None);
        let cold = store(&mut vault, "Cold", StoreKind::Exchange, None);
        let shop = store(&mut vault, "Shop", StoreKind::Exchange, None);
        crate::usecases::taxes::business::set_store_business(&mut vault, &shop, true).unwrap();
        for (target, price, stamp) in [
            (&shop, "10000", "2026-01-01T00:00:00Z"),
            (&hot, "30000", "2026-01-02T00:00:00Z"),
            (&cold, "50000", "2026-01-03T00:00:00Z"),
        ] {
            let mut buy = income_of(target, btc(), "1", price, "buy");
            at(&mut buy, stamp);
            add_transaction(&mut vault, buy).unwrap();
        }
        let mut sold = sale_with_fee(&cold, "1", "60000", "60000", "0");
        at(&mut sold, "2026-03-01T00:00:00Z");
        add_transaction(&mut vault, sold).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        let crypto = get_personal_taxes(&vault, Some(2026), today).crypto;
        assert_eq!(
            crypto.rows[0].cost,
            Amount::from(3_000_000),
            "the oldest personal lot (Hot), not the business one and not the sold account's own"
        );
    }

    fn buy_with_fee(
        store: &str,
        quantity: &str,
        price: &str,
        fee: &str,
        stamp: &str,
    ) -> Transaction {
        let cost = amount(quantity) * amount(price);
        let mut tx = Transaction::TradeSpot(kopek_model::TradeSpotTx {
            meta: meta("buy", &[]),
            store_id: store.into(),
            sold: kopek_model::TradeSide {
                asset: usd(),
                qty: cost,
                price: usd_price("1"),
            },
            bought: kopek_model::TradeSide {
                asset: btc(),
                qty: amount(quantity),
                price: usd_price(price),
            },
            fee: fee_usd(fee),
            liquidity: None,
            order_id: None,
        });
        at(&mut tx, stamp);
        tx
    }

    fn fee_in_the_lot(method: CryptoMethod) -> kopek_reports::taxes::personal::CryptoGain {
        let (_dir, mut vault) = empty_vault();
        rub_per_dollar(&mut vault);
        vault.doc.taxes.personal.crypto_method = method;
        let hot = store(&mut vault, "Hot", StoreKind::Exchange, None);
        let mut cash = income(&hot, "200000", "cash");
        at(&mut cash, "2025-12-01T00:00:00Z");
        add_transaction(&mut vault, cash).unwrap();
        add_transaction(
            &mut vault,
            buy_with_fee(&hot, "1", "30000", "10", "2026-01-01T00:00:00Z"),
        )
        .unwrap();
        add_transaction(
            &mut vault,
            buy_with_fee(&hot, "1", "50000", "0", "2026-02-01T00:00:00Z"),
        )
        .unwrap();
        let mut sold = sale_with_fee(&hot, "1", "60000", "60000", "0");
        at(&mut sold, "2026-03-01T00:00:00Z");
        add_transaction(&mut vault, sold).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        get_personal_taxes(&vault, Some(2026), today).crypto
    }

    #[test]
    fn personal_taxes_the_buy_fee_is_part_of_the_lot_cost_in_fifo() {
        let crypto = fee_in_the_lot(CryptoMethod::Fifo);
        assert_eq!(
            (crypto.rows[0].cost, crypto.rows[0].gain),
            (Amount::from(3_001_000), Amount::from(2_999_000)),
            "buy 1 at 3M + a 1000 fee, sell at 6M"
        );
    }

    #[test]
    fn personal_taxes_the_buy_fee_is_part_of_the_average_cost() {
        let crypto = fee_in_the_lot(CryptoMethod::AverageCost);
        assert_eq!(
            (crypto.rows[0].cost, crypto.rows[0].gain),
            (Amount::from(4_000_500), Amount::from(1_999_500))
        );
    }

    fn sold_beyond_the_lots(
        method: CryptoMethod,
        bought: Option<&str>,
    ) -> kopek_reports::taxes::personal::CryptoGain {
        let (_dir, mut vault) = empty_vault();
        rub_per_dollar(&mut vault);
        vault.doc.taxes.personal.crypto_method = method;
        let hot = store(&mut vault, "Hot", StoreKind::Exchange, None);
        if let Some(quantity) = bought {
            let mut buy = income_of(&hot, btc(), quantity, "30000", "buy");
            at(&mut buy, "2026-01-01T00:00:00Z");
            add_transaction(&mut vault, buy).unwrap();
        }
        let mut sold = sale_with_fee(&hot, "3", "180000", "60000", "0");
        at(&mut sold, "2026-03-01T00:00:00Z");
        add_transaction(&mut vault, sold).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        get_personal_taxes(&vault, Some(2026), today).crypto
    }

    #[test]
    fn personal_taxes_a_sale_beyond_the_lots_lists_the_uncovered_part_by_both_methods() {
        for method in [CryptoMethod::Fifo, CryptoMethod::AverageCost] {
            let crypto = sold_beyond_the_lots(method, Some("1"));
            assert_eq!(
                crypto.rows.len(),
                2,
                "{method:?}: the covered and the uncovered part"
            );
            let (known, unknown) = (&crypto.rows[0], &crypto.rows[1]);
            assert!(known.cost_known && !unknown.cost_known);
            assert_eq!(
                (known.quantity, known.proceeds, known.gain),
                (
                    Amount::from(1),
                    Amount::from(6_000_000),
                    Amount::from(3_000_000)
                )
            );
            assert_eq!(
                (
                    unknown.quantity,
                    unknown.proceeds,
                    unknown.cost,
                    unknown.gain
                ),
                (
                    Amount::from(2),
                    Amount::from(12_000_000),
                    Amount::ZERO,
                    Amount::ZERO
                )
            );
            assert_eq!(
                known.proceeds + unknown.proceeds,
                Amount::from(18_000_000),
                "the parts make the whole sale"
            );
            assert_eq!(
                (crypto.gain, crypto.unknown_cost),
                (Amount::from(3_000_000), 1)
            );
        }
    }

    #[test]
    fn personal_taxes_a_sale_with_no_lots_at_all_is_one_unknown_row() {
        for method in [CryptoMethod::Fifo, CryptoMethod::AverageCost] {
            let crypto = sold_beyond_the_lots(method, None);
            assert_eq!(crypto.rows.len(), 1, "{method:?}");
            let row = &crypto.rows[0];
            assert_eq!(
                (row.cost_known, row.quantity, row.proceeds, row.gain),
                (
                    false,
                    Amount::from(3),
                    Amount::from(18_000_000),
                    Amount::ZERO
                )
            );
            assert_eq!((crypto.gain, crypto.unknown_cost), (Amount::ZERO, 1));
        }
    }

    fn eth() -> kopek_model::AssetRef {
        kopek_model::AssetRef::crypto(
            "ETH",
            "Ethereum",
            Some("ethereum"),
            crate::model::chain::Chain::Ethereum,
        )
    }

    fn swap_btc_for_eth(store: &str, fee: &str, stamp: &str) -> Transaction {
        let mut tx = Transaction::TradeSpot(kopek_model::TradeSpotTx {
            meta: meta("swap", &[]),
            store_id: store.into(),
            sold: kopek_model::TradeSide {
                asset: btc(),
                qty: amount("1"),
                price: usd_price("60000"),
            },
            bought: kopek_model::TradeSide {
                asset: eth(),
                qty: amount("20"),
                price: usd_price("3000"),
            },
            fee: fee_usd(fee),
            liquidity: None,
            order_id: None,
        });
        at(&mut tx, stamp);
        tx
    }

    fn eth_sale(store: &str, stamp: &str) -> Transaction {
        let mut tx = Transaction::TradeSpot(kopek_model::TradeSpotTx {
            meta: meta("sell eth", &[]),
            store_id: store.into(),
            sold: kopek_model::TradeSide {
                asset: eth(),
                qty: amount("20"),
                price: usd_price("4000"),
            },
            bought: kopek_model::TradeSide {
                asset: usd(),
                qty: amount("80000"),
                price: usd_price("1"),
            },
            fee: None,
            liquidity: None,
            order_id: None,
        });
        at(&mut tx, stamp);
        tx
    }

    fn swap_then_sell(
        method: CryptoMethod,
        btc_bought: bool,
    ) -> kopek_reports::taxes::personal::CryptoGain {
        let (_dir, mut vault) = empty_vault();
        rub_per_dollar(&mut vault);
        vault.doc.taxes.personal.crypto_method = method;
        let hot = store(&mut vault, "Hot", StoreKind::Exchange, None);
        if btc_bought {
            let mut buy = income_of(&hot, btc(), "1", "30000", "buy");
            at(&mut buy, "2026-01-01T00:00:00Z");
            add_transaction(&mut vault, buy).unwrap();
        }
        add_transaction(
            &mut vault,
            swap_btc_for_eth(&hot, "10", "2026-02-01T00:00:00Z"),
        )
        .unwrap();
        add_transaction(&mut vault, eth_sale(&hot, "2026-03-01T00:00:00Z")).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        get_personal_taxes(&vault, Some(2026), today).crypto
    }

    #[test]
    fn personal_taxes_an_exchange_fee_stays_with_a_costed_sale_and_not_in_the_bought_lot() {
        for method in [CryptoMethod::Fifo, CryptoMethod::AverageCost] {
            let crypto = swap_then_sell(method, true);
            let rows: Vec<(&str, Amount, Amount)> = crypto
                .rows
                .iter()
                .map(|row| (row.asset.as_str(), row.fee, row.gain))
                .collect();
            assert_eq!(
                rows,
                [
                    ("coin:bitcoin", Amount::from(1000), Amount::from(2_999_000)),
                    ("coin:ethereum", Amount::ZERO, Amount::from(2_000_000)),
                ],
                "{method:?}: the fee once, on the BTC sale; the ETH lot cost 6M, no fee"
            );
        }
    }

    #[test]
    fn personal_taxes_an_exchange_fee_goes_to_the_bought_lot_when_the_sold_leg_has_no_cost() {
        for method in [CryptoMethod::Fifo, CryptoMethod::AverageCost] {
            let crypto = swap_then_sell(method, false);
            let rows: Vec<(&str, bool, Amount, Amount)> = crypto
                .rows
                .iter()
                .map(|row| (row.asset.as_str(), row.cost_known, row.fee, row.gain))
                .collect();
            assert_eq!(
                rows,
                [
                    ("coin:bitcoin", false, Amount::ZERO, Amount::ZERO),
                    ("coin:ethereum", true, Amount::ZERO, Amount::from(1_999_000)),
                ],
                "{method:?}: no sale row to carry the fee, so the ETH lot costs 6M + the 1000 fee"
            );
        }
    }
}
