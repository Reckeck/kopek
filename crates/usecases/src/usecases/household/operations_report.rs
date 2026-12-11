//! «Отчёт для печати» of the operations list (board 374518 «Экспорт»): the operations a filter keeps, summed in the
//! base currency the way the list's result sums them (an operation's net — what came in minus what went out, a move
//! inside one wallet counts nothing), drawn by `kopek-household::operations_pdf`. Kept in memory until the user saves
//! it (no plaintext at rest).

use std::collections::BTreeMap;

use kopek_base::calendar::Calendar;
use kopek_base::time::secs_or_now;
use kopek_contract::TransactionsPdfInput;
use kopek_household::operations_pdf::{OperationRow, OperationsReport, render_operations_pdf};
use kopek_model::{LegRole, Transaction, VaultDoc};

use crate::Amount;
use crate::error::{Error, Result};
use crate::ipc_contract::cryptotrack::purchases::CardPurchaseRow;
use crate::money::books::Books;
use crate::money::ledger;
use crate::money::tree::{find_store, root_of};
use crate::service::Session;
use crate::usecases::cryptotrack::purchases::purchase_rows;
use crate::usecases::household::ledger::VaultSources;

fn category_name(doc: &VaultDoc, names: &BTreeMap<String, String>, key: &str) -> String {
    doc.categories
        .iter()
        .find(|category| category.key == key)
        .and_then(|category| category.name.clone())
        .or_else(|| names.get(key).cloned())
        .unwrap_or_else(|| key.to_owned())
}

fn store_name(doc: &VaultDoc, id: &str) -> String {
    find_store(doc, id).map_or_else(|| id.to_owned(), |store| store.name.clone())
}

/// The amount a row shows: the net of one asset, else (a move, a conversion: `true`) what went out, unsigned.
fn shown_amount(tx: &Transaction) -> (Amount, String, bool) {
    let legs: Vec<_> = tx
        .legs()
        .into_iter()
        .filter(|leg| leg.role == LegRole::Principal)
        .collect();
    let Some(first) = legs.first() else {
        return (Amount::ZERO, String::new(), false);
    };
    let symbol = first.asset.symbol.clone();
    let one_asset = legs
        .iter()
        .all(|leg| leg.asset.symbol.eq_ignore_ascii_case(&symbol));
    let net = legs.iter().fold(Amount::ZERO, |sum, leg| sum + leg.amount);
    if one_asset && !net.is_zero() {
        return (net, symbol, false);
    }
    let out = legs
        .iter()
        .find(|leg| leg.amount.is_negative())
        .unwrap_or(first);
    (out.amount.abs(), out.asset.symbol.clone(), true)
}

/// What a filter keeps, as the report says it.
pub fn operations_report(
    books: &Books,
    txs: &[Transaction],
    input: &TransactionsPdfInput,
    zone: &str,
) -> OperationsReport {
    let doc = books.doc();
    let base = books.base().to_owned();
    let cal = Calendar::new(zone);
    let mut report = OperationsReport {
        language: if input.locale.starts_with("ru") {
            "ru".into()
        } else {
            "en".into()
        },
        from: input
            .filter
            .from
            .as_deref()
            .and_then(|day| day.parse().ok()),
        to: input.filter.to.as_deref().and_then(|day| day.parse().ok()),
        conditions: input.conditions.clone(),
        base_currency: base.clone(),
        ..OperationsReport::default()
    };
    let no_category = if report.language == "ru" {
        "Без категории"
    } else {
        "No category"
    };
    let mut spent: BTreeMap<String, Amount> = BTreeMap::new();
    let mut ordered: Vec<&Transaction> = txs.iter().collect();
    ordered.sort_by_key(|tx| kopek_model::iso_to_millis(&tx.meta().timestamp));
    for tx in ordered {
        let meta = tx.meta();
        let secs = secs_or_now(&meta.timestamp);
        let category = meta
            .categories
            .first()
            .map(|key| category_name(doc, &input.category_names, key))
            .unwrap_or_default();
        let principal: Vec<_> = tx
            .legs()
            .into_iter()
            .filter(|leg| leg.role == LegRole::Principal)
            .collect();
        let mut stores: Vec<String> = Vec::new();
        for leg in &principal {
            let name = store_name(doc, &leg.store_id);
            if !stores.contains(&name) {
                stores.push(name);
            }
        }
        let internal = tx.is_internal(|id| root_of(doc, id));
        if !internal {
            let mut net = Amount::ZERO;
            let mut priced = true;
            for leg in &principal {
                let price = books.rate_book().leg_price_in_base(leg, &base, secs);
                priced &= !price.is_zero() || leg.amount.is_zero();
                net += leg.amount * price;
            }
            if !priced {
                report.unpriced += 1;
            } else if net.is_positive() {
                report.income += net;
            } else if net.is_negative() {
                report.expense += net.abs();
                let key = if category.is_empty() {
                    no_category.to_owned()
                } else {
                    category.clone()
                };
                *spent.entry(key).or_insert(Amount::ZERO) += net.abs();
            }
        }
        let description = match meta.comment.trim() {
            "" => meta
                .contact_id
                .as_deref()
                .and_then(|id| doc.contacts.iter().find(|contact| contact.id == id))
                .map(|contact| contact.name.clone())
                .unwrap_or_default(),
            comment => comment.to_owned(),
        };
        let (amount, currency, moved) = shown_amount(tx);
        report.rows.push(OperationRow {
            date: cal
                .date_of_iso(&meta.timestamp)
                .unwrap_or_else(|| cal.date_of(secs)),
            description,
            category,
            account: stores.join(" › "),
            amount,
            currency,
            moved: moved || internal,
        });
    }
    report.income = report.income.round(2);
    report.expense = report.expense.round(2);
    let mut categories: Vec<(String, Amount)> = spent
        .into_iter()
        .map(|(name, sum)| (name, sum.round(2)))
        .collect();
    categories.sort_by(|left, right| right.1.cmp(&left.1).then(left.0.cmp(&right.0)));
    report.categories = categories;
    report
}

/// The card purchases the list shows with the same filter (purchases-journal J2), so the report sums what the screen
/// sums: the shop as the description, the price as the amount, what the budget counts for it (in the base currency)
/// in the spending and its category; a refund lowers them. A purchase without a value is counted apart, as unpriced.
pub fn add_purchases(
    report: &mut OperationsReport,
    rows: &[CardPurchaseRow],
    names: &BTreeMap<String, String>,
    doc: &VaultDoc,
) {
    if rows.is_empty() {
        return;
    }
    let no_category = if report.language == "ru" {
        "Без категории"
    } else {
        "No category"
    };
    let mut spent: BTreeMap<String, Amount> = report.categories.drain(..).collect();
    for row in rows {
        let category = row
            .categories
            .first()
            .map(|key| category_name(doc, names, key))
            .unwrap_or_default();
        match row.value_base {
            Some(value) => {
                report.expense += value;
                let key = if category.is_empty() {
                    no_category.to_owned()
                } else {
                    category.clone()
                };
                *spent.entry(key).or_insert(Amount::ZERO) += value;
            }
            None => report.unpriced += 1,
        }
        let (amount, currency) = match (row.price, &row.price_currency) {
            (Some(price), Some(code)) => (price, code.clone()),
            _ => (
                row.value.unwrap_or(Amount::ZERO).abs(),
                row.currency.clone(),
            ),
        };
        report.rows.push(OperationRow {
            date: row.day.parse().unwrap_or_default(),
            description: row.shop.clone().unwrap_or_default(),
            category,
            account: row.store_name.clone(),
            amount: if row.refund { amount } else { -amount },
            currency,
            moved: false,
        });
    }
    report.rows.sort_by_key(|row| row.date);
    report.expense = report.expense.round(2);
    let mut categories: Vec<(String, Amount)> = spent
        .into_iter()
        .filter(|(_, sum)| !sum.is_zero())
        .map(|(name, sum)| (name, sum.round(2)))
        .collect();
    categories.sort_by(|left, right| right.1.cmp(&left.1).then(left.0.cmp(&right.0)));
    report.categories = categories;
}

/// The PDF bytes and a file name: `operations-<from>-<to>.pdf`, `operations.pdf` for all time.
pub fn transactions_pdf(
    vault: &Session,
    input: &TransactionsPdfInput,
    zone: &str,
) -> Result<(String, Vec<u8>)> {
    let books = vault.books();
    let txs = ledger::list_transactions(&books, &VaultSources(vault), &input.filter, zone)?;
    let mut report = operations_report(&books, &txs, input, zone);
    let bought = ledger::filtered_purchases(&books, &VaultSources(vault), &input.filter, zone)?;
    add_purchases(
        &mut report,
        &purchase_rows(&books, &bought, zone),
        &input.category_names,
        books.doc(),
    );
    let bytes = render_operations_pdf(&report).map_err(Error::InvalidInput)?;
    let span: Vec<&str> = [input.filter.from.as_deref(), input.filter.to.as_deref()]
        .into_iter()
        .flatten()
        .collect();
    let name = if span.is_empty() {
        "operations.pdf".to_owned()
    } else {
        format!("operations-{}.pdf", span.join("-"))
    };
    Ok((name, bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::money::ledger::TxFilter;
    use crate::sandbox::SandboxDir;
    use crate::service::test_support::*;
    use kopek_model::StoreKind;

    #[test]
    fn income_and_spending_sum_by_category_and_a_move_counts_nothing() {
        let (_dir, mut vault) = empty_vault();
        let card = store(&mut vault, "Карта", StoreKind::Bank, None);
        let cash = store(&mut vault, "Наличные", StoreKind::Bank, None);
        let mut pay = payment(&card, "300", "Обед");
        pay.meta_mut().categories = vec!["groceries".into()];
        let mut salary = income(&card, "1000", "");
        salary.meta_mut().categories = vec!["salary".into()];
        let txs = vec![salary, pay, transfer(&card, &cash, "100")];
        let input = TransactionsPdfInput {
            locale: "ru".into(),
            category_names: BTreeMap::from([("groceries".into(), "Продукты".into())]),
            ..TransactionsPdfInput::default()
        };
        let report = operations_report(&vault.books(), &txs, &input, "UTC");
        assert_eq!(report.rows.len(), 3);
        assert_eq!(
            report.categories,
            vec![("Продукты".to_owned(), report.expense)]
        );
        assert!(report.income.is_positive() && report.expense.is_positive());
        let moved = report.rows.iter().find(|row| row.moved).unwrap();
        assert_eq!(moved.amount, amount("100"));
        assert_eq!(moved.account, "Карта › Наличные");
    }

    #[test]
    fn the_file_is_named_by_the_period() {
        let (_dir, vault) = empty_vault();
        let input = TransactionsPdfInput {
            filter: TxFilter {
                from: Some("2026-11-01".into()),
                to: Some("2026-11-30".into()),
                ..TxFilter::default()
            },
            locale: "en".into(),
            ..TransactionsPdfInput::default()
        };
        let (name, bytes) = transactions_pdf(&vault, &input, "UTC").unwrap();
        assert_eq!(name, "operations-2026-11-01-2026-11-30.pdf");
        assert!(bytes.starts_with(b"%PDF-"));
    }

    /// The built-in category names as the screen sends them: the Russian locale's `categories.default.*`.
    fn screen_category_names() -> BTreeMap<String, String> {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../src/shared/config/i18n/locales/ru.json"
        );
        let locale: BTreeMap<String, serde_json::Value> =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        locale
            .into_iter()
            .filter_map(|(key, value)| {
                Some((
                    key.strip_prefix("categories.default.")?.to_owned(),
                    value.as_str()?.to_owned(),
                ))
            })
            .collect()
    }

    /// A demo month as a printed report, over two pages; `KOPEK_OPERATIONS_PDF_SAMPLE=<path>` keeps the file.
    #[test]
    fn a_demo_month_prints_with_the_screen_names() {
        let cache = tempfile::tempdir().unwrap();
        let vault = SandboxDir::in_cache(cache.path())
            .create(chrono::NaiveDate::from_ymd_opt(2026, 12, 7).unwrap())
            .unwrap();
        let input = TransactionsPdfInput {
            filter: TxFilter {
                from: Some("2026-11-01".into()),
                to: Some("2026-11-30".into()),
                ..TxFilter::default()
            },
            locale: "ru".into(),
            conditions: "Ноябрь 2026".into(),
            category_names: screen_category_names(),
        };
        let (name, bytes) = transactions_pdf(&vault, &input, "Europe/Moscow").unwrap();
        if let Ok(path) = std::env::var("KOPEK_OPERATIONS_PDF_SAMPLE") {
            std::fs::write(path, &bytes).unwrap();
        }
        assert_eq!(name, "operations-2026-11-01-2026-11-30.pdf");
        assert!(bytes.starts_with(b"%PDF-"));
        let books = vault.books();
        let txs =
            ledger::list_transactions(&books, &VaultSources(&vault), &input.filter, "UTC").unwrap();
        let report = operations_report(&books, &txs, &input, "UTC");
        assert!(report.rows.len() > 10);
        assert!(report.rows.iter().any(|row| row.category == "Продукты"));
        assert!(report.categories.iter().any(|(name, _)| name == "Продукты"));
    }
}
