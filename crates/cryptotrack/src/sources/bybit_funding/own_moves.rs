//! Which Funding rows an own transfer already explains.

use kopek_base::Amount;
use kopek_model::{ACCOUNT_FUND, FundingDirection, FundingRow, InterTransfer};

use super::{OWN_TRANSFER_SECS, same_coin};

/// A transfer that touches FUND, claimable once.
struct Candidate {
    id: String,
    coin: String,
    amount: Amount,
    secs: i64,
    /// The direction FUND's row has: `Out` when FUND is the source.
    side: FundingDirection,
    used: bool,
}

pub(super) struct OwnMoves {
    candidates: Vec<Candidate>,
}

impl OwnMoves {
    /// The transfers with FUND on exactly one side; the rest, and unreadable ones, explain nothing.
    pub(super) fn new(transfers: &[InterTransfer]) -> Self {
        let mut candidates: Vec<Candidate> = transfers.iter().filter_map(candidate).collect();
        candidates.sort_by(|left, right| left.id.cmp(&right.id));
        Self { candidates }
    }

    /// Whether a transfer explains `row`; that transfer is then used up. The nearest in time wins,
    /// then the smallest id.
    pub(super) fn explains(&mut self, row: &FundingRow) -> bool {
        let found = self
            .candidates
            .iter()
            .enumerate()
            .filter(|(_, candidate)| {
                !candidate.used
                    && candidate.side == row.direction
                    && candidate.amount == row.amount
                    && same_coin(&candidate.coin, &row.currency)
                    && (candidate.secs - row.time_secs).abs() <= OWN_TRANSFER_SECS
            })
            .min_by_key(|(_, candidate)| ((candidate.secs - row.time_secs).abs(), &candidate.id))
            .map(|(at, _)| at);
        match found {
            Some(at) => {
                self.candidates[at].used = true;
                true
            }
            None => false,
        }
    }
}

fn candidate(transfer: &InterTransfer) -> Option<Candidate> {
    let from_fund = transfer
        .from_account_type
        .trim()
        .eq_ignore_ascii_case(ACCOUNT_FUND);
    let to_fund = transfer
        .to_account_type
        .trim()
        .eq_ignore_ascii_case(ACCOUNT_FUND);
    let side = match (from_fund, to_fund) {
        (true, false) => FundingDirection::Out,
        (false, true) => FundingDirection::In,
        _ => return None,
    };
    Some(Candidate {
        id: transfer.transfer_id.clone(),
        coin: transfer.coin.clone(),
        amount: Amount::parse(transfer.amount.trim()).ok()?,
        secs: transfer
            .timestamp
            .trim()
            .parse::<i64>()
            .ok()?
            .div_euclid(1000),
        side,
        used: false,
    })
}
