//! The Funding account rows of Bybit that are not card rows, as operations of the module: a pure
//! function from the rows and the user's own transfers to operations.
//!
//! Rules (card-fx spec, "The other Funding movements"):
//!
//! 1. A row is `fund:{currcCursor}` (a conversion: the smallest cursor of its rows); the
//!    operation's id is [`ids::event`] over that, per account. One row id makes one operation.
//! 2. Card rows are left to [`super::bybit_card`]. Earn rows are skipped: `/v5/earn/yield` and
//!    the inter-transfer list give the income and the moves, a second record would count twice.
//! 3. A row that is a move between the user's own accounts is skipped when an own transfer
//!    explains it: the same coin and amount, within [`OWN_TRANSFER_SECS`], on the side of FUND the
//!    transfer names; one transfer explains one row. Never by a word in the type name.
//! 4. Convert rows within [`CONVERT_GAP_SECS`] of each other that are exactly one row of a coin out
//!    and one row of another coin in are one Swap. Anything else stays single moves.
//! 5. An airdrop that comes in is a Claim (income). Everything else, an unknown type too, is a
//!    Transfer of one leg whose `method` is the type's name (else its key), so the screen can name
//!    it. The balance is right before the name is.
//! 6. A zero amount makes nothing. A row validation refuses is counted in
//!    [`FundingCounts::refused`], never lost silently.
//!
//! The output does not depend on the order of the input.

use kopek_model::{
    CryptoDirection, CryptoLeg, CryptoTx, CryptoTxKind, FundingDirection, FundingRow, InterTransfer,
};

use super::bybit_card::FUNDING_CARD_KIND;
use super::bybit_common::{Shape, build, net_legs, rfc3339, row_leg, same_coin};
use own_moves::OwnMoves;

mod own_moves;
#[cfg(test)]
mod tests;

/// The type key of an Earn row (`showBusiType`).
pub const FUNDING_EARN_KIND: &str = "fundingAccountRecordEarn";

/// Rows of one conversion lie at most this far apart, in seconds.
const CONVERT_GAP_SECS: i64 = 5;
/// An own transfer explains a row at most this far from it, in seconds.
const OWN_TRANSFER_SECS: i64 = 120;
/// The longest `method` an operation keeps.
const MAX_METHOD_CHARS: usize = 64;

/// What was done with the rows, in numbers.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct FundingCounts {
    /// Conversions that became one Swap.
    pub swaps: usize,
    /// Airdrops that became a Claim.
    pub claims: usize,
    /// Rows that became a plain move, conversion rows that did not pair up included.
    pub moves: usize,
    /// Earn rows skipped.
    pub earn_rows: usize,
    /// Rows skipped because an own transfer explains them.
    pub own_rows: usize,
    /// Rows of zero amount.
    pub zero_rows: usize,
    /// Operations validation refused or whose time cannot be written.
    pub refused: usize,
}

/// The operations of one read and what was left aside.
#[derive(Debug, Clone, PartialEq)]
pub struct FundingAssembly {
    /// By time then id.
    pub operations: Vec<CryptoTx>,
    pub counts: FundingCounts,
}

enum Class {
    Earn,
    Convert,
    Airdrop,
    Plain,
}

fn class_of(row: &FundingRow) -> Class {
    let named = |name: &str| {
        row.kind_name
            .as_deref()
            .is_some_and(|have| have.trim().eq_ignore_ascii_case(name))
    };
    if row.kind == FUNDING_EARN_KIND || named("Earn") {
        Class::Earn
    } else if named("Convert") {
        Class::Convert
    } else if named("Airdrop") {
        Class::Airdrop
    } else {
        Class::Plain
    }
}

/// Operations of the Funding rows that are not the card's.
pub fn assemble(
    account_id: &str,
    rows: &[FundingRow],
    own_transfers: &[InterTransfer],
) -> FundingAssembly {
    let mut made = Made::default();
    let mut own = OwnMoves::new(own_transfers);
    let mut conversions: Vec<&FundingRow> = Vec::new();
    for row in ordered(rows) {
        if !row.amount.is_positive() {
            made.counts.zero_rows += 1;
            continue;
        }
        match class_of(row) {
            Class::Earn => made.counts.earn_rows += 1,
            Class::Convert => conversions.push(row),
            Class::Airdrop if row.direction == FundingDirection::In => {
                made.counts.claims += 1;
                made.push(row_operation(account_id, row, CryptoTxKind::Claim, None));
            }
            Class::Airdrop | Class::Plain => {
                if own.explains(row) {
                    made.counts.own_rows += 1;
                } else {
                    made.plain(account_id, row);
                }
            }
        }
    }
    for cluster in clusters(&conversions) {
        match swap_legs(&cluster) {
            Some(legs) => made.swap(account_id, &cluster, legs),
            None => cluster.iter().for_each(|row| made.plain(account_id, row)),
        }
    }
    made.operations
        .sort_by(|left, right| (&left.time, &left.id).cmp(&(&right.time, &right.id)));
    FundingAssembly {
        operations: made.operations,
        counts: made.counts,
    }
}

#[derive(Default)]
struct Made {
    operations: Vec<CryptoTx>,
    counts: FundingCounts,
}

impl Made {
    fn push(&mut self, operation: Option<CryptoTx>) {
        match operation {
            Some(operation) => self.operations.push(operation),
            None => self.counts.refused += 1,
        }
    }

    fn plain(&mut self, account_id: &str, row: &FundingRow) {
        self.counts.moves += 1;
        self.push(row_operation(
            account_id,
            row,
            CryptoTxKind::Transfer,
            Some(method_of(row)),
        ));
    }

    fn swap(&mut self, account_id: &str, cluster: &[&FundingRow], legs: Vec<CryptoLeg>) {
        self.counts.swaps += 1;
        let first = cluster.iter().map(|row| row.time_secs).min().unwrap_or(0);
        let cursor = cluster.iter().map(|row| row.cursor_id.as_str()).min();
        let operation = cursor.zip(rfc3339(first)).and_then(|(cursor, time)| {
            build(
                account_id,
                &exec_id(cursor),
                time,
                Shape {
                    kind: CryptoTxKind::Swap,
                    method: None,
                    legs,
                    purchase: None,
                },
            )
        });
        self.push(operation);
    }
}

/// The non-card rows, one per cursor, in a fixed order whatever order they came in.
fn ordered(rows: &[FundingRow]) -> Vec<&FundingRow> {
    let mut kept: Vec<&FundingRow> = rows
        .iter()
        .filter(|row| row.kind != FUNDING_CARD_KIND)
        .collect();
    kept.sort_by(|left, right| {
        (&left.cursor_id, left.time_secs, &left.currency, left.amount).cmp(&(
            &right.cursor_id,
            right.time_secs,
            &right.currency,
            right.amount,
        ))
    });
    kept.dedup_by(|later, earlier| later.cursor_id == earlier.cursor_id);
    kept.sort_by(|left, right| {
        (left.time_secs, &left.cursor_id).cmp(&(right.time_secs, &right.cursor_id))
    });
    kept
}

/// Rows in time order, split where the gap to the previous row is over [`CONVERT_GAP_SECS`].
fn clusters<'a>(rows: &[&'a FundingRow]) -> Vec<Vec<&'a FundingRow>> {
    let mut groups: Vec<Vec<&FundingRow>> = Vec::new();
    for &row in rows {
        match groups.last_mut() {
            Some(group)
                if group
                    .last()
                    .is_some_and(|last| row.time_secs - last.time_secs <= CONVERT_GAP_SECS) =>
            {
                group.push(row);
            }
            _ => groups.push(vec![row]),
        }
    }
    groups
}

/// The out leg then the in leg, when the cluster is exactly one row out and one row in, of two
/// different coins. More rows could be two conversions run together, which cannot be told apart.
fn swap_legs(cluster: &[&FundingRow]) -> Option<Vec<CryptoLeg>> {
    if cluster.len() != 2 {
        return None;
    }
    let mut legs = net_legs(cluster.iter().copied())?;
    let [first, second] = legs.as_mut_slice() else {
        return None;
    };
    if first.direction == second.direction {
        return None;
    }
    if first.direction == CryptoDirection::In {
        std::mem::swap(first, second);
    }
    Some(legs)
}

fn exec_id(cursor: &str) -> String {
    format!("fund:{cursor}")
}

/// The type's name, else its key.
fn method_of(row: &FundingRow) -> String {
    row.kind_name
        .as_deref()
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .unwrap_or(row.kind.trim())
        .chars()
        .take(MAX_METHOD_CHARS)
        .collect()
}

fn row_operation(
    account_id: &str,
    row: &FundingRow,
    kind: CryptoTxKind,
    method: Option<String>,
) -> Option<CryptoTx> {
    build(
        account_id,
        &exec_id(&row.cursor_id),
        rfc3339(row.time_secs)?,
        Shape {
            kind,
            method,
            legs: vec![row_leg(row)],
            purchase: None,
        },
    )
}
