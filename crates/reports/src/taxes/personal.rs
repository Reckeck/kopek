//! Personal taxes (redesign v3.5, ADR 07, v35-q7; boards «Tax export — personal pack», «foreign accounts»): the year's
//! realised crypto gain with НДФЛ at the user's own rate (no default), and the movement of each foreign account
//! (start / in / out / end, in the account's asset, «как в форме отчёта»). Kopek only counts: whether a report is due is
//! the consultant's call (the board says so).

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::{NoticeCategory, NoticeRecord, notice_at, notice_title};

/// A realised result of one closing trade, in the tax currency.
#[derive(Debug, Clone, PartialEq)]
pub struct ClosedTrade {
    pub date: NaiveDate,
    pub gain: Amount,
}

/// «Крипта»: the year's realised gain; `tax` only when the user set a rate.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoGain {
    pub trades: u32,
    /// The sum of the profitable trades.
    pub profit: Amount,
    /// The sum of the losing trades, ≤ 0.
    pub loss: Amount,
    /// `profit + loss`: the 3-НДФЛ line data.
    pub gain: Amount,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub rate: Option<Amount>,
    /// An estimate: `max(gain, 0) × rate`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub tax: Option<Amount>,
}

pub fn crypto_gain(trades: &[ClosedTrade], year: i32, rate: Option<Amount>) -> CryptoGain {
    let of_year: Vec<&ClosedTrade> = trades
        .iter()
        .filter(|trade| trade.date.year() == year)
        .collect();
    let profit = of_year
        .iter()
        .map(|trade| trade.gain)
        .filter(|gain| gain.is_positive())
        .fold(Amount::ZERO, |sum, gain| sum + gain);
    let loss = of_year
        .iter()
        .map(|trade| trade.gain)
        .filter(|gain| gain.is_negative())
        .fold(Amount::ZERO, |sum, gain| sum + gain);
    let gain = profit + loss;
    let tax = rate.map(|rate| {
        let base = if gain.is_positive() {
            gain
        } else {
            Amount::ZERO
        };
        (base * rate / Amount::from(100)).round(0)
    });
    CryptoGain {
        trades: of_year.len() as u32,
        profit,
        loss,
        gain,
        rate,
        tax,
    }
}

/// One signed movement of a foreign account in its asset.
#[derive(Debug, Clone, PartialEq)]
pub struct AccountMove {
    pub date: NaiveDate,
    pub amount: Amount,
}

/// «Движение за год» of one foreign account and asset.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ForeignAccountYear {
    pub store_id: String,
    pub name: String,
    pub country: String,
    pub asset: String,
    pub start: Amount,
    pub incoming: Amount,
    /// ≤ 0.
    pub outgoing: Amount,
    pub end: Amount,
}

/// Start, in, out, end of `year`; `end` is the balance on `to` (31 December, or today while the year is open).
pub fn account_year(
    moves: &[AccountMove],
    year: i32,
    to: NaiveDate,
) -> (Amount, Amount, Amount, Amount) {
    let sum = |chosen: &mut dyn Iterator<Item = &AccountMove>| {
        chosen.fold(Amount::ZERO, |total, item| total + item.amount)
    };
    let start = sum(&mut moves.iter().filter(|item| item.date.year() < year));
    let within = || {
        moves
            .iter()
            .filter(|item| item.date.year() == year && item.date <= to)
    };
    let incoming = sum(&mut within().filter(|item| item.amount.is_positive()));
    let outgoing = sum(&mut within().filter(|item| item.amount.is_negative()));
    (start, incoming, outgoing, start + incoming + outgoing)
}

/// The foreign-account report reminder for the past year: 7 days and 1 day before the due date.
pub fn foreign_report_notice(
    due: NaiveDate,
    year: i32,
    today: NaiveDate,
    ru: bool,
    delivered_at: &str,
) -> Option<NoticeRecord> {
    let lead = (due - today).num_days();
    if ![7, 1].contains(&lead) {
        return None;
    }
    let body = if ru {
        format!("До {due} — отчёт о движении по зарубежным счетам за {year}")
    } else {
        format!("By {due}: the foreign accounts report for {year}")
    };
    Some(notice_at(
        NoticeCategory::Tax,
        format!("tax:foreign:{year}:{lead}"),
        notice_title(NoticeCategory::Tax, ru),
        body,
        None,
        format!("{}T00:00:00Z", today.format("%Y-%m-%d")),
        delivered_at.to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    #[test]
    fn personal_tax_crypto_gain_has_no_tax_without_the_users_rate() {
        let trades = [
            ClosedTrade {
                date: day("2026-03-01"),
                gain: amount("16000"),
            },
            ClosedTrade {
                date: day("2026-05-01"),
                gain: amount("-1400"),
            },
            ClosedTrade {
                date: day("2025-05-01"),
                gain: amount("9999"),
            },
        ];
        let none = crypto_gain(&trades, 2026, None);
        assert_eq!(
            (none.trades, none.gain, none.tax),
            (2, amount("14600"), None)
        );
        let rated = crypto_gain(&trades, 2026, Some(amount("13")));
        assert_eq!(
            rated.tax,
            Some(amount("1898")),
            "board: 14 600 ₽ → ≈ 1 898 ₽"
        );
    }

    #[test]
    fn personal_tax_foreign_account_movement_of_the_board() {
        let moves = [
            AccountMove {
                date: day("2024-06-01"),
                amount: amount("1420"),
            },
            AccountMove {
                date: day("2025-02-01"),
                amount: amount("3100"),
            },
            AccountMove {
                date: day("2025-09-01"),
                amount: amount("-2440"),
            },
            AccountMove {
                date: day("2026-01-10"),
                amount: amount("500"),
            },
        ];
        let (start, incoming, outgoing, end) = account_year(&moves, 2025, day("2025-12-31"));
        assert_eq!(
            (start, incoming, outgoing, end),
            (
                amount("1420"),
                amount("3100"),
                amount("-2440"),
                amount("2080")
            )
        );
        let notice =
            foreign_report_notice(day("2026-06-01"), 2025, day("2026-05-25"), true, "now").unwrap();
        assert!(notice.body.contains("2025"));
        assert!(
            foreign_report_notice(day("2026-06-01"), 2025, day("2026-05-20"), true, "now")
                .is_none()
        );
    }
}
