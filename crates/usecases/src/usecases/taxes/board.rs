//! «Налоги» (redesign v3.5, ADR 07, decision 7): the year's estimate from the operations. Activity income is an
//! income to a business account (or marked «Деловая») that is not sorted as an own transfer, a refund or a loan; an
//! unsorted one counts meanwhile and is listed. A tax payment is an expense tagged with what it pays (v35-q6).

use chrono::{Datelike, NaiveDate};

use crate::ipc_contract::{TaxBoardView, UnsortedIncome};
use crate::money::interest::{calendar_of, tx_day};
use crate::money::rates::convert_at;
use crate::service::Session;
use kopek_base::Amount;
use kopek_model::{ContactKind, IncomeKind, TaxPaymentKind, TaxRegime, Transaction, TxTax};
use kopek_reports::taxes::npd::{NpdBoard, NpdIncome, Payer, npd_board};
use kopek_reports::taxes::reserve::{DeadlineKind, TaxDeadline, tax_reserve};
use kopek_reports::taxes::usn_expense::{
    ExpenseStanding, TaxExpense, UsnExpenseBoard, usn_expense_board,
};
use kopek_reports::taxes::usn_income::{
    PaidTax, TaxIncome, UsnIncomeBoard, extra_contribution, usn_income_board,
};

/// The tax currency of the regimes v3.5 covers.
pub const TAX_CURRENCY: &str = "rub";

/// The day an operation falls on for the user: the vault's calendar, not the first ten characters of the UTC moment
/// (a receipt at 22:30 UTC on 31 March is 1 April in Moscow, the second quarter).
pub(crate) fn tax_day(vault: &Session, timestamp: &str) -> Option<NaiveDate> {
    tx_day(&calendar_of(&vault.doc), timestamp)
}

/// An income to a business account (or marked «Деловая») that is not sorted as something other than activity.
fn is_activity(vault: &Session, topup: &kopek_model::TopupTx) -> bool {
    let account = vault
        .doc
        .stores
        .iter()
        .any(|store| store.id == topup.store_id && store.business);
    let tax = topup.meta.tax.as_ref();
    !kopek_model::is_opening_balance(&topup.meta.categories)
        && TxTax::business_or(tax, account)
        && tax
            .and_then(|tax| tax.income_kind)
            .is_none_or(|kind| kind == IncomeKind::Activity)
}

/// Who paid an income: a company contact, another contact (an individual), or nobody marked.
fn payer_of(vault: &Session, topup: &kopek_model::TopupTx) -> Payer {
    let contact = topup
        .meta
        .contact_id
        .as_deref()
        .and_then(|id| vault.doc.contacts.iter().find(|contact| contact.id == id));
    match contact.map(|contact| contact.kind) {
        Some(ContactKind::Company) => Payer::Company,
        Some(_) => Payer::Individual,
        None => Payer::Unmarked,
    }
}

/// The year's activity income (sorted or not) and how much of it is unsorted, in the tax currency. Each income comes with who paid it (НПД: the companies' rate). The base is what arrived (net): the tax an income had withheld (`TxTax.withheld`) is not added back (receipt-tax-cashback owner question Q3, proposal accepted).
pub(crate) fn activity_income(
    vault: &Session,
    year: i32,
) -> (Vec<(TaxIncome, Payer)>, UnsortedIncome) {
    let (incomes, unsorted) = activity_income_through(vault, year);
    let of_year = incomes
        .into_iter()
        .filter(|(income, _)| income.date.year() == year)
        .collect();
    (of_year, unsorted)
}

/// Like [`activity_income`] but with the earlier years too (the НПД deduction is spent from the first month); the
/// unsorted count is the year's alone.
fn activity_income_through(
    vault: &Session,
    year: i32,
) -> (Vec<(TaxIncome, Payer)>, UnsortedIncome) {
    let books = vault.books();
    let mut incomes = Vec::new();
    let mut unsorted = UnsortedIncome {
        count: 0,
        amount: Amount::ZERO,
    };
    for tx in &vault.doc.transactions {
        let Transaction::Topup(topup) = tx else {
            continue;
        };
        let Some(date) = tax_day(vault, &topup.meta.timestamp).filter(|date| date.year() <= year)
        else {
            continue;
        };
        if !is_activity(vault, topup) {
            continue;
        }
        let kind = topup.meta.tax.as_ref().and_then(|tax| tax.income_kind);
        let Some(amount) = convert_at(
            &books,
            topup.amount,
            &topup.asset.symbol,
            TAX_CURRENCY,
            &topup.meta.timestamp,
        ) else {
            continue;
        };
        if kind.is_none() && date.year() == year {
            unsorted.count += 1;
            unsorted.amount += amount;
        }
        incomes.push((TaxIncome { date, amount }, payer_of(vault, topup)));
    }
    (incomes, unsorted)
}

/// The 1 % contribution of the year before `year`, from its activity income: paid by 1 July of `year`, it reduces
/// the tax of `year`.
fn prior_year_extra(vault: &Session, year: i32) -> Amount {
    let income = activity_income(vault, year - 1)
        .0
        .iter()
        .fold(Amount::ZERO, |sum, (item, _)| sum + item.amount);
    extra_contribution(&vault.doc.taxes.year(year - 1), income)
}

/// The УСН «Доходы» board of `year` over `incomes`: last year's 1 % joins the reduction.
pub(crate) fn usn_income_of(
    vault: &Session,
    year: i32,
    incomes: &[TaxIncome],
    payments: &[PaidTax],
) -> UsnIncomeBoard {
    usn_income_board(
        year,
        &vault.doc.taxes.year(year),
        incomes,
        payments,
        prior_year_extra(vault, year),
    )
}

/// The year's business expenses (not tax payments), each with its standing for УСН 15 % (v35-q5): accepted when
/// deductible with a document, or a contribution paid.
fn business_expenses(vault: &Session, year: i32) -> Vec<TaxExpense> {
    let books = vault.books();
    vault
        .doc
        .transactions
        .iter()
        .filter_map(|tx| {
            let Transaction::Payment(payment) = tx else {
                return None;
            };
            let date =
                tax_day(vault, &payment.meta.timestamp).filter(|date| date.year() == year)?;
            let account = vault
                .doc
                .stores
                .iter()
                .any(|store| store.id == payment.store_id && store.business);
            let tax = payment.meta.tax.as_ref();
            if !TxTax::business_or(tax, account) {
                return None;
            }
            let standing = match tax.and_then(|tax| tax.payment.as_ref()).map(|tag| tag.kind) {
                Some(TaxPaymentKind::ContributionsFixed | TaxPaymentKind::ContributionsExtra) => {
                    ExpenseStanding::Accepted
                }
                Some(_) => return None,
                None => {
                    let category = payment.meta.categories.first().and_then(|key| {
                        vault
                            .doc
                            .categories
                            .iter()
                            .find(|category| &category.key == key)
                    });
                    let default = category
                        .and_then(|category| category.deductible)
                        .unwrap_or(false);
                    let document = tax.is_some_and(|tax| tax.document_id.is_some());
                    match (TxTax::deductible_or(tax, default), document) {
                        (true, true) => ExpenseStanding::Accepted,
                        (true, false) => ExpenseStanding::NoDocument,
                        (false, _) => ExpenseStanding::NotListed,
                    }
                }
            };
            let amount = convert_at(
                &books,
                payment.amount,
                &payment.asset.symbol,
                TAX_CURRENCY,
                &payment.meta.timestamp,
            )?;
            Some(TaxExpense {
                date,
                amount,
                standing,
            })
        })
        .collect()
}

/// The tagged tax payments, in the tax currency.
pub(crate) fn tax_payments(vault: &Session) -> Vec<PaidTax> {
    let books = vault.books();
    vault
        .doc
        .transactions
        .iter()
        .filter_map(|tx| {
            let Transaction::Payment(payment) = tx else {
                return None;
            };
            let tag = payment.meta.tax.as_ref()?.payment.clone()?;
            let amount = convert_at(
                &books,
                payment.amount,
                &payment.asset.symbol,
                TAX_CURRENCY,
                &payment.meta.timestamp,
            )?;
            Some(PaidTax {
                kind: tag.kind,
                year: tag.year,
                part: tag.part,
                date: tax_day(vault, &payment.meta.timestamp)?,
                amount,
            })
        })
        .collect()
}

fn deadline(
    kind: DeadlineKind,
    date: &str,
    part: Option<u8>,
    amount: Amount,
    paid: Amount,
) -> TaxDeadline {
    TaxDeadline {
        kind,
        date: date.to_string(),
        part,
        amount,
        paid,
    }
}

/// УСН «Доходы»: the three advances, the year's tax and both contributions.
fn usn_income_deadlines(board: &UsnIncomeBoard) -> Vec<TaxDeadline> {
    let mut out: Vec<TaxDeadline> = board
        .periods
        .iter()
        .map(|period| {
            let kind = if period.quarter == 4 {
                DeadlineKind::UsnYear
            } else {
                DeadlineKind::UsnAdvance
            };
            let part = (period.quarter < 4).then_some(period.quarter);
            deadline(kind, &period.due_date, part, period.due, period.paid)
        })
        .collect();
    out.push(deadline(
        DeadlineKind::ContributionsFixed,
        &board.fixed_due,
        None,
        board.fixed_contributions,
        board.fixed_paid,
    ));
    out.push(deadline(
        DeadlineKind::ContributionsExtra,
        &board.extra_due,
        None,
        board.extra_contribution,
        board.extra_paid,
    ));
    out
}

/// УСН «Доходы − расходы»: the advances, the year's tax, the fixed contributions and the 1 %.
fn usn_expense_deadlines(
    board: &UsnExpenseBoard,
    year: i32,
    values: &kopek_model::TaxYear,
    paid: &[PaidTax],
) -> Vec<TaxDeadline> {
    let paid_of = |kind: TaxPaymentKind| {
        paid.iter()
            .filter(|payment| payment.year == year && payment.kind == kind)
            .fold(Amount::ZERO, |sum, payment| sum + payment.amount)
    };
    let mut out: Vec<TaxDeadline> = board
        .periods
        .iter()
        .map(|period| {
            let kind = if period.quarter == 4 {
                DeadlineKind::UsnYear
            } else {
                DeadlineKind::UsnAdvance
            };
            let part = (period.quarter < 4).then_some(period.quarter);
            deadline(kind, &period.due_date, part, period.due, period.paid)
        })
        .collect();
    out.push(deadline(
        DeadlineKind::ContributionsFixed,
        &values.fixed_due.in_year(year),
        None,
        values.fixed_contributions,
        paid_of(TaxPaymentKind::ContributionsFixed),
    ));
    out.push(deadline(
        DeadlineKind::ContributionsExtra,
        &values.extra_due.in_year(year),
        None,
        board.extra_contribution,
        paid_of(TaxPaymentKind::ContributionsExtra),
    ));
    out
}

fn npd_deadlines(board: &NpdBoard) -> Vec<TaxDeadline> {
    board
        .months
        .iter()
        .map(|month| {
            deadline(
                DeadlineKind::NpdMonth,
                &month.due_date,
                Some(month.month),
                month.tax,
                month.paid,
            )
        })
        .collect()
}

/// `get_tax_board`: the estimate of `year` (default: today's) for the regime set in «Налоги и отчётность».
pub fn get_tax_board(vault: &Session, year: Option<i32>, today: NaiveDate) -> TaxBoardView {
    let year = year.unwrap_or(today.year());
    let settings = &vault.doc.taxes;
    let values = settings.year(year);
    let (paid_by, unsorted) = activity_income(vault, year);
    let incomes: Vec<TaxIncome> = paid_by.iter().map(|(income, _)| income.clone()).collect();
    let paid = tax_payments(vault);
    let usn_income = (settings.regime == TaxRegime::UsnIncome)
        .then(|| usn_income_of(vault, year, &incomes, &paid));
    let usn_expense = (settings.regime == TaxRegime::UsnIncomeExpense).then(|| {
        usn_expense_board(
            year,
            &values,
            &incomes,
            &business_expenses(vault, year),
            &paid,
        )
    });
    let npd = (settings.regime == TaxRegime::Npd).then(|| {
        npd_board(
            year,
            &values,
            settings.npd_deduction_start(),
            &activity_income_through(vault, year)
                .0
                .iter()
                .map(|(income, payer)| NpdIncome {
                    date: income.date,
                    amount: income.amount,
                    payer: *payer,
                })
                .collect::<Vec<_>>(),
            &paid,
        )
    });
    let mut deadlines = Vec::new();
    if let Some(board) = &usn_income {
        deadlines.extend(usn_income_deadlines(board));
    }
    if let Some(board) = &usn_expense {
        deadlines.extend(usn_expense_deadlines(board, year, &values, &paid));
    }
    if let Some(board) = &npd {
        deadlines.extend(npd_deadlines(board));
    }
    deadlines.sort_by(|left, right| left.date.cmp(&right.date));
    let income = incomes
        .iter()
        .fold(Amount::ZERO, |sum, item| sum + item.amount);
    let total = deadlines
        .iter()
        .fold(Amount::ZERO, |sum, item| sum + item.amount);
    let paid_total = deadlines
        .iter()
        .fold(Amount::ZERO, |sum, item| sum + item.paid);
    let reserve = tax_reserve(&settings.reserve, year, income, total, paid_total);
    deadlines.extend(super::personal::personal_deadlines(vault, year));
    deadlines.sort_by(|left, right| left.date.cmp(&right.date));
    TaxBoardView {
        year,
        regime: settings.regime,
        as_of: today.format("%Y-%m-%d").to_string(),
        currency: TAX_CURRENCY.into(),
        usn_income,
        usn_expense,
        npd,
        unsorted,
        deadlines,
        reserve,
        rates_confirmed: settings.rates_confirmed(year),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ipc_contract::UpdateTaxSettingsInput;
    use crate::service::test_support::*;
    use crate::usecases::money::transactions::add_transaction;
    use crate::usecases::taxes::business::set_store_business;
    use crate::usecases::taxes::settings::update_tax_settings;
    use kopek_model::{StoreKind, TaxPayment, TaxPaymentKind};

    fn rub_income(store: &str, raw: &str, stamp: &str, tax: Option<TxTax>) -> Transaction {
        let mut tx = income(store, raw, "salary");
        at(&mut tx, stamp);
        if let Transaction::Topup(inner) = &mut tx {
            inner.asset.symbol = "RUB".into();
            inner.meta.tax = tax;
        }
        tx
    }

    #[test]
    fn tax_board_reads_business_income_and_tagged_payments() {
        let (_dir, mut vault) = empty_vault();
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(true),
                regime: Some(TaxRegime::UsnIncome),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        let card = store(&mut vault, "Card", StoreKind::Bank, None);
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        set_store_business(&mut vault, &business, true).unwrap();
        let sorted = TxTax {
            income_kind: Some(IncomeKind::Activity),
            ..TxTax::default()
        };
        for (raw, stamp) in [
            ("360000", "2026-02-10"),
            ("420000", "2026-05-10"),
            ("400000", "2026-08-10"),
        ] {
            add_transaction(
                &mut vault,
                rub_income(
                    &business,
                    raw,
                    &format!("{stamp}T10:00:00Z"),
                    Some(sorted.clone()),
                ),
            )
            .unwrap();
        }
        // Unsorted, still activity meanwhile.
        add_transaction(
            &mut vault,
            rub_income(&business, "320000", "2026-11-10T10:00:00Z", None),
        )
        .unwrap();
        // Not the tax base: an own transfer to the business account, and a personal card's income.
        let own = TxTax {
            income_kind: Some(IncomeKind::OwnTransfer),
            ..TxTax::default()
        };
        add_transaction(
            &mut vault,
            rub_income(&business, "50000", "2026-06-01T10:00:00Z", Some(own)),
        )
        .unwrap();
        add_transaction(
            &mut vault,
            rub_income(&card, "70000", "2026-06-01T10:00:00Z", None),
        )
        .unwrap();
        // «Деловая» on a personal card counts.
        let marked = TxTax {
            business: Some(true),
            income_kind: Some(IncomeKind::Activity),
            ..TxTax::default()
        };
        add_transaction(
            &mut vault,
            rub_income(&card, "0.01", "2026-06-01T10:00:00Z", Some(marked)),
        )
        .unwrap();
        let mut advance = payment(&business, "13410", "taxes");
        at(&mut advance, "2026-10-27T10:00:00Z");
        if let Transaction::Payment(inner) = &mut advance {
            inner.asset.symbol = "RUB".into();
            inner.meta.tax = Some(TxTax {
                payment: Some(TaxPayment {
                    kind: TaxPaymentKind::UsnAdvance,
                    year: 2026,
                    part: Some(3),
                }),
                ..TxTax::default()
            });
        }
        add_transaction(&mut vault, advance).unwrap();

        let view = get_tax_board(&vault, None, today);
        assert_eq!(view.unsorted.count, 1);
        assert_eq!(view.unsorted.amount, amount("320000"));
        assert_eq!(view.deadlines.len(), 6);
        assert_eq!(view.reserve.need, amount("88590"));
        let board = view.usn_income.expect("УСН «Доходы»");
        assert_eq!(board.income, amount("1500000.01"));
        assert_eq!(board.advances_paid, amount("13410"));
        assert_eq!(board.left, amount("19200"));
    }

    fn usn_vault(today: NaiveDate) -> (tempfile::TempDir, Session, String) {
        let (dir, mut vault) = empty_vault();
        update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(true),
                regime: Some(TaxRegime::UsnIncome),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        set_store_business(&mut vault, &business, true).unwrap();
        (dir, vault, business)
    }

    fn activity() -> Option<TxTax> {
        Some(TxTax {
            income_kind: Some(IncomeKind::Activity),
            ..TxTax::default()
        })
    }

    #[test]
    fn tax_board_last_years_one_percent_reduces_this_years_tax() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 2).unwrap();
        let (_dir, mut vault, business) = usn_vault(today);
        for stamp in ["2025-06-10T10:00:00Z", "2026-02-10T10:00:00Z"] {
            add_transaction(
                &mut vault,
                rub_income(&business, "1500000", stamp, activity()),
            )
            .unwrap();
        }
        let board = get_tax_board(&vault, Some(2026), today)
            .usn_income
            .expect("УСН «Доходы»");
        assert_eq!(board.tax, amount("90000"));
        assert_eq!(
            board.payable,
            amount("20610"),
            "90 000 − 57 390 − 12 000 (1 % of 2025)"
        );
    }

    #[test]
    fn tax_board_dates_follow_the_users_calendar() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 2).unwrap();
        let (_dir, mut vault, business) = usn_vault(today);
        vault.doc.settings.schedule_timezone = Some("Europe/Moscow".into());
        add_transaction(
            &mut vault,
            rub_income(&business, "1000", "2026-03-31T22:30:00Z", activity()),
        )
        .unwrap();
        let board = get_tax_board(&vault, Some(2026), today)
            .usn_income
            .expect("УСН «Доходы»");
        assert_eq!(
            (board.periods[0].income, board.periods[1].income),
            (Amount::ZERO, amount("1000")),
            "01:30 on 1 April in Moscow is the 2nd quarter"
        );
    }

    #[test]
    fn tax_board_usn_15_sorts_expenses_and_npd_reads_the_payer_kind() {
        let (_dir, mut vault) = empty_vault();
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        let regime = |vault: &mut Session, regime| {
            update_tax_settings(
                vault,
                UpdateTaxSettingsInput {
                    enabled: Some(true),
                    regime: Some(regime),
                    ..Default::default()
                },
                today,
            )
            .unwrap();
        };
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        set_store_business(&mut vault, &business, true).unwrap();
        let company = crate::model::contact::Contact {
            id: "client".into(),
            kind: ContactKind::Company,
            ..Default::default()
        };
        vault.doc.contacts.push(company);
        let mut from_company = rub_income(&business, "50000", "2026-11-12T10:00:00Z", None);
        from_company.meta_mut().contact_id = Some("client".into());
        add_transaction(&mut vault, from_company).unwrap();
        add_transaction(
            &mut vault,
            rub_income(&business, "34000", "2026-11-05T10:00:00Z", None),
        )
        .unwrap();
        let spend = |vault: &mut Session, raw: &str, tax: Option<TxTax>| {
            let mut tx = payment(&business, raw, "office");
            at(&mut tx, "2026-06-01T10:00:00Z");
            if let Transaction::Payment(inner) = &mut tx {
                inner.asset.symbol = "RUB".into();
                inner.meta.tax = tax;
            }
            add_transaction(vault, tx).unwrap();
        };
        let with_document = TxTax {
            deductible: Some(true),
            document_id: Some("att-1".into()),
            ..TxTax::default()
        };
        spend(&mut vault, "10000", Some(with_document));
        spend(
            &mut vault,
            "2000",
            Some(TxTax {
                deductible: Some(true),
                ..TxTax::default()
            }),
        );
        spend(&mut vault, "3000", None);

        regime(&mut vault, TaxRegime::UsnIncomeExpense);
        let usn = get_tax_board(&vault, None, today)
            .usn_expense
            .expect("УСН 15 %");
        assert_eq!(usn.income, amount("84000"));
        assert_eq!(usn.accepted.amount, amount("10000"));
        assert_eq!(usn.no_document.amount, amount("2000"));
        assert_eq!(
            usn.not_listed.amount,
            amount("3000"),
            "the category has no deductible default"
        );
        assert_eq!(usn.base, amount("74000"));

        regime(&mut vault, TaxRegime::Npd);
        let npd = get_tax_board(&vault, None, today).npd.expect("НПД");
        assert_eq!(
            npd.months[0].tax,
            amount("3020"),
            "34 000 × 3 % + 50 000 × 4 % while the 10 000 ₽ deduction lasts"
        );
        assert_eq!(npd.deduction_left, amount("8660"));
        assert_eq!(
            npd.unmarked.len(),
            1,
            "the 34 000 has no contact: counted as an individual's, listed"
        );
        assert_eq!(npd.unmarked[0].amount, amount("34000"));
    }

    #[test]
    fn tax_board_without_a_regime_has_no_estimate() {
        let (_dir, vault) = empty_vault();
        let view = get_tax_board(
            &vault,
            Some(2026),
            NaiveDate::from_ymd_opt(2026, 11, 26).unwrap(),
        );
        assert_eq!(view.regime, TaxRegime::None);
        assert!(view.usn_income.is_none());
    }

    #[test]
    fn an_edit_without_a_tax_side_keeps_the_stored_one_and_an_empty_one_clears_it() {
        use crate::usecases::money::transactions::update_transaction;
        let (_dir, mut vault) = empty_vault();
        let card = store(&mut vault, "Card", StoreKind::Bank, None);
        let kind = TxTax {
            income_kind: Some(kopek_model::IncomeKind::Activity),
            ..Default::default()
        };
        let saved = add_transaction(
            &mut vault,
            rub_income(&card, "1000", "2026-11-05T10:00:00Z", Some(kind.clone())),
        )
        .unwrap();
        let id = saved.meta().id.clone();
        let mut edited = rub_income(&card, "1000", "2026-11-05T10:00:00Z", None);
        edited.meta_mut().comment = "note".into();
        let kept = update_transaction(&mut vault, &id, edited).unwrap();
        assert_eq!(kept.meta().tax.as_ref(), Some(&kind));
        assert_eq!(kept.meta().comment, "note");
        let cleared = update_transaction(
            &mut vault,
            &id,
            rub_income(
                &card,
                "1000",
                "2026-11-05T10:00:00Z",
                Some(TxTax::default()),
            ),
        )
        .unwrap();
        assert_eq!(cleared.meta().tax, None);
    }

    #[test]
    fn an_opening_balance_on_a_business_account_is_not_income() {
        let (_dir, mut vault) = empty_vault();
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(true),
                regime: Some(TaxRegime::UsnIncome),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        set_store_business(&mut vault, &business, true).unwrap();
        let mut opening = rub_income(&business, "200000", "2026-11-01T10:00:00Z", None);
        opening.meta_mut().categories = vec![kopek_model::OPENING_BALANCE_CATEGORY.to_string()];
        add_transaction(&mut vault, opening).unwrap();
        let board = get_tax_board(&vault, Some(2026), today);
        assert_eq!(board.usn_income.unwrap().income, Amount::ZERO);
        assert_eq!(board.unsorted.count, 0);
        assert!(crate::usecases::taxes::export::business_operations(&vault, 2026).is_empty());
    }

    #[test]
    fn tax_board_npd_deduction_start_is_the_users_setting() {
        let (_dir, mut vault) = empty_vault();
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(true),
                regime: Some(TaxRegime::Npd),
                npd_deduction_left: Some(amount("340")),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        set_store_business(&mut vault, &business, true).unwrap();
        add_transaction(
            &mut vault,
            rub_income(&business, "34000", "2026-11-05T10:00:00Z", None),
        )
        .unwrap();
        let npd = get_tax_board(&vault, None, today).npd.expect("НПД");
        assert_eq!(
            npd.months[0].tax,
            amount("1020"),
            "340 of deduction: 34 000 × 4 % − 340"
        );
        assert_eq!(npd.deduction_left, Amount::ZERO);
    }

    #[test]
    fn tax_board_usn_15_has_advances_and_the_one_percent_deadlines() {
        let (_dir, mut vault) = empty_vault();
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(true),
                regime: Some(TaxRegime::UsnIncomeExpense),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        set_store_business(&mut vault, &business, true).unwrap();
        add_transaction(
            &mut vault,
            rub_income(&business, "3000000", "2026-02-10T10:00:00Z", activity()),
        )
        .unwrap();
        let mut spend = payment(&business, "1000000", "office");
        at(&mut spend, "2026-02-12T10:00:00Z");
        if let Transaction::Payment(inner) = &mut spend {
            inner.asset.symbol = "RUB".into();
            inner.meta.tax = Some(TxTax {
                deductible: Some(true),
                document_id: Some("doc".into()),
                ..TxTax::default()
            });
        }
        add_transaction(&mut vault, spend).unwrap();
        let view = get_tax_board(&vault, None, today);
        let kinds: Vec<_> = view
            .deadlines
            .iter()
            .map(|item| (item.date.as_str(), item.kind, item.amount))
            .collect();
        assert!(
            kinds.contains(&("2026-04-28", DeadlineKind::UsnAdvance, amount("300000"))),
            "{kinds:?}"
        );
        assert!(
            kinds
                .iter()
                .any(|(_, kind, sum)| *kind == DeadlineKind::ContributionsExtra
                    && *sum == amount("17000")),
            "1 % of 3 000 000 − 1 000 000 − 300 000: {kinds:?}"
        );
        assert!(
            kinds
                .iter()
                .any(|(date, kind, _)| *date == "2027-04-28" && *kind == DeadlineKind::UsnYear),
            "{kinds:?}"
        );
    }
}
