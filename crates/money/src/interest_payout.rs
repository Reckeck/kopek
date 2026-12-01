//! Q110: the day the bank pays deposit interest and the period that payout
//! covers. A payout on day D of a month covers the days from the previous
//! payout up to the day before D; the app books it on D.

use chrono::{Datelike, Duration, NaiveDate};

use kopek_base::Amount;
use kopek_base::calendar::{clamp_day, first_of_month, month_key};
use kopek_model::{DepositTerms, InterestDay, Store, Transaction, VaultDoc};

/// One payout: the day it is booked on, the days it covers (`from..=to`)
/// and the key that books it once.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Payout {
    pub day: NaiveDate,
    pub from: NaiveDate,
    pub to: NaiveDate,
    /// `YYYY-MM` of the month just ended for a payout on the 1st (the key
    /// vaults from before Q110 used), else the payout's own `YYYY-MM-DD`.
    pub key: String,
}

/// The day number the terms pay on, before clamping to a month.
fn day_number(terms: &DepositTerms) -> u8 {
    match terms.interest_day {
        None => 1,
        Some(InterestDay::Day(day)) => day.clamp(1, 31),
        Some(InterestDay::LastDay) => 31,
        Some(InterestDay::Opening) => terms
            .opened_at
            .as_deref()
            .and_then(|raw| NaiveDate::parse_from_str(raw, "%Y-%m-%d").ok())
            .and_then(|opened| u8::try_from(opened.day()).ok())
            .unwrap_or(1),
    }
}

/// The payout day in the month of `month`.
pub fn payout_in(terms: &DepositTerms, month: NaiveDate) -> NaiveDate {
    clamp_day(month, day_number(terms))
}

fn month_before(day: NaiveDate) -> NaiveDate {
    first_of_month(day) - Duration::days(1)
}

/// The latest payout on or before `today`.
pub fn last_payout(terms: &DepositTerms, today: NaiveDate) -> Payout {
    let this_month = payout_in(terms, today);
    let day = if this_month <= today {
        this_month
    } else {
        payout_in(terms, month_before(today))
    };
    let from = payout_in(terms, month_before(day));
    let to = day - Duration::days(1);
    let key = if day.day() == 1 {
        month_key(to)
    } else {
        day.format("%Y-%m-%d").to_string()
    };
    Payout { day, from, to, key }
}

/// The last interest the app booked on an account, for its «Условия» card.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct LastInterest {
    /// The operation's moment (ISO), its sum now and what the app worked out.
    pub timestamp: String,
    pub amount: Amount,
    pub booked: Amount,
    pub confirmed: bool,
}

/// The account's last automatic interest, while its operation exists.
pub fn last_interest(doc: &VaultDoc, store: &Store) -> Option<LastInterest> {
    let check = store.deposit.as_ref()?.interest_check.as_ref()?;
    let tx = doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == check.tx_id)?;
    let Transaction::Topup(topup) = tx else {
        return None;
    };
    Some(LastInterest {
        timestamp: topup.meta.timestamp.clone(),
        amount: topup.amount,
        booked: check.booked,
        confirmed: check.confirmed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::Capitalization;

    fn date(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    fn terms(day: Option<InterestDay>, opened: Option<&str>) -> DepositTerms {
        DepositTerms {
            rates: Vec::new(),
            capitalization: Capitalization::Monthly,
            opened_at: opened.map(str::to_owned),
            term_months: None,
            topup_months: None,
            auto_accrue: true,
            interest_day: day,
            interest_check: None,
            pds: None,
            partial_withdrawal: false,
        }
    }

    #[test]
    fn without_a_day_the_first_pays_for_the_month_before() {
        let payout = last_payout(&terms(None, None), date("2026-02-03"));
        assert_eq!(payout.day, date("2026-02-01"));
        assert_eq!(
            (payout.from, payout.to),
            (date("2026-01-01"), date("2026-01-31"))
        );
        assert_eq!(payout.key, "2026-01");
    }

    #[test]
    fn the_fifteenth_pays_from_the_last_fifteenth() {
        let rules = terms(Some(InterestDay::Day(15)), None);
        let before = last_payout(&rules, date("2026-11-14"));
        assert_eq!(before.day, date("2026-10-15"));
        let on = last_payout(&rules, date("2026-11-15"));
        assert_eq!(on.day, date("2026-11-15"));
        assert_eq!((on.from, on.to), (date("2026-10-15"), date("2026-11-14")));
        assert_eq!(on.key, "2026-11-15");
    }

    #[test]
    fn the_thirty_first_falls_on_februarys_last_day() {
        let rules = terms(Some(InterestDay::Day(31)), None);
        assert_eq!(
            last_payout(&rules, date("2026-03-05")).day,
            date("2026-02-28")
        );
        assert_eq!(
            last_payout(&rules, date("2028-03-05")).day,
            date("2028-02-29")
        );
        let march = last_payout(&rules, date("2026-03-31"));
        assert_eq!(
            (march.from, march.to),
            (date("2026-02-28"), date("2026-03-30"))
        );
    }

    #[test]
    fn last_day_pays_on_each_months_end() {
        let rules = terms(Some(InterestDay::LastDay), None);
        assert_eq!(
            last_payout(&rules, date("2026-04-30")).day,
            date("2026-04-30")
        );
        assert_eq!(
            last_payout(&rules, date("2026-04-29")).day,
            date("2026-03-31")
        );
    }

    #[test]
    fn opening_day_follows_the_opening_date() {
        let rules = terms(Some(InterestDay::Opening), Some("2026-01-31"));
        assert_eq!(
            last_payout(&rules, date("2026-02-28")).day,
            date("2026-02-28")
        );
        let without = terms(Some(InterestDay::Opening), None);
        assert_eq!(last_payout(&without, date("2026-02-03")).key, "2026-01");
    }
}
