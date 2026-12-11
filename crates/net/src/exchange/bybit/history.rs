//! One pass over a window of a Bybit account's history: the card's records and points, the Funding
//! rows and the owner's own moves (card-fx spec, "Sync and the balance").
//!
//! The reader asks for one page at a time, with a pause between requests. A rate limit (10006) is
//! waited out with growing pauses while the total time stays under a cap. Any page that cannot be
//! read ends the pass with an error: a pass is returned whole or not at all, because a half read
//! would make the stored history wrong (a missing own move shows its Funding row as a second move,
//! a missing page removes what it held).
//!
//! The decisions (the weekly windows, the pauses, when to stop paging a card list, whether anything
//! moved) are plain functions; the HTTP is the client's.

use std::collections::HashSet;
use std::time::{Duration, Instant};

use kopek_base::error::Error;
use kopek_model::{CardPoint, CardRecord, FundingRow, InterTransfer};

use super::BybitClient;
use super::card::{CardReadError, CardRecordKind};

/// A window of the Funding or transfer lists is this long at most: under the 7 days they refuse.
const WINDOW_SPAN_SECS: i64 = 6 * 24 * 60 * 60;
/// Pages of one window or list after which something is wrong (a cursor that does not end).
const MAX_PAGES: usize = 400;
/// Network failures retried before the pass gives up (the rate limit has its own cap, the time).
const MAX_NETWORK_RETRIES: u32 = 2;
/// A purchase is authorised days before it clears, and a refund comes days after it; a card list is
/// read this far past the window so the pairs are complete.
const CARD_LOOKBACK_SECS: i64 = 14 * 24 * 60 * 60;

/// How slowly the reader asks and how long it may wait.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Pacing {
    /// Pause before each request.
    pub gap: Duration,
    /// The first pause after a failure that waiting can cure; it doubles up to `max_wait`.
    pub first_wait: Duration,
    pub max_wait: Duration,
    /// The whole pass is given up when it has run this long.
    pub budget: Duration,
}

impl Default for Pacing {
    fn default() -> Self {
        Self {
            gap: Duration::from_millis(1_200),
            first_wait: Duration::from_secs(5),
            max_wait: Duration::from_secs(60),
            budget: Duration::from_secs(20 * 60),
        }
    }
}

/// What to read. The caller works the numbers out from what it remembers
/// (`cryptotrack::service::exchange_window`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HistoryPlan {
    /// The start of the window when the card was read in the last complete pass.
    pub from_secs: i64,
    /// The start when it was not (a first pass, an earlier `since`, a card that was not readable):
    /// the whole history is read again so the card claims its Funding rows.
    pub full_from_secs: i64,
    /// The card was read in the last complete pass.
    pub card_known: bool,
    /// The end of the window: now.
    pub to_secs: i64,
}

/// A pass that was read to its end.
#[derive(Debug, Clone, Default)]
pub struct HistoryPass {
    pub authorised: Vec<CardRecord>,
    pub cleared: Vec<CardRecord>,
    pub points: Vec<CardPoint>,
    pub funding: Vec<FundingRow>,
    pub own_transfers: Vec<InterTransfer>,
    /// The key could read the card. When not, the three card lists are empty.
    pub card_access: bool,
    /// The window read in full, seconds.
    pub from_secs: i64,
    pub to_secs: i64,
    /// Rows that could not be understood and were left out.
    pub skipped: usize,
}

/// Reads history through one client with one pace.
pub struct HistoryReader<'client> {
    client: &'client BybitClient,
    api_key: &'client str,
    api_secret: &'client str,
    pace: Pace,
}

/// The pauses and the time cap of one pass.
struct Pace {
    pacing: Pacing,
    started: Instant,
    asked: bool,
}

impl<'client> HistoryReader<'client> {
    pub fn new(
        client: &'client BybitClient,
        api_key: &'client str,
        api_secret: &'client str,
        pacing: Pacing,
    ) -> Self {
        Self {
            client,
            api_key,
            api_secret,
            pace: Pace {
                pacing,
                started: Instant::now(),
                asked: false,
            },
        }
    }

    /// Read the plan's window to its end, or fail: nothing partial is returned.
    pub async fn read(&mut self, plan: HistoryPlan) -> Result<HistoryPass, CardReadError> {
        let mut pass = HistoryPass {
            card_access: true,
            ..HistoryPass::default()
        };
        let floor = plan.card_known.then(|| plan.from_secs - CARD_LOOKBACK_SECS);
        match self.read_card(floor, &mut pass).await {
            Ok(()) => {}
            Err(CardReadError::NoCardAccess) => {
                pass.card_access = false;
                pass.authorised.clear();
                pass.cleared.clear();
                pass.points.clear();
            }
            Err(other) => return Err(other),
        }
        pass.from_secs = if pass.card_access && !plan.card_known {
            plan.full_from_secs.min(plan.from_secs)
        } else {
            plan.from_secs
        };
        pass.to_secs = plan.to_secs;
        for (from, to) in weekly_windows(pass.from_secs, pass.to_secs) {
            let rows = self.funding_window(from, to, &mut pass.skipped).await?;
            merge_by(&mut pass.funding, rows, |row| row.cursor_id.clone());
            let moves = self.transfer_window(from, to).await?;
            merge_by(&mut pass.own_transfers, moves, |item| {
                item.transfer_id.clone()
            });
        }
        Ok(pass)
    }

    /// Funding rows created in `[from_secs, to_secs]`, whole. For the check that nothing moved
    /// while a pass ran.
    pub async fn funding_between(
        &mut self,
        from_secs: i64,
        to_secs: i64,
    ) -> Result<Vec<FundingRow>, CardReadError> {
        let mut rows = Vec::new();
        let mut skipped = 0;
        for (from, to) in weekly_windows(from_secs, to_secs) {
            let found = self.funding_window(from, to, &mut skipped).await?;
            merge_by(&mut rows, found, |row| row.cursor_id.clone());
        }
        Ok(rows)
    }

    /// The live balances, asked again while an account is missing (the likely cause is the rate
    /// limit): after the last try the read says it is not complete.
    pub async fn balances(&mut self) -> Result<super::BalancesRead, Error> {
        let mut wait = self.pace.pacing.first_wait;
        let mut tries = 0;
        loop {
            self.pace.pause().await;
            let read = self
                .client
                .balances_read(self.api_key, self.api_secret)
                .await?;
            tries += 1;
            if read.complete
                || !read.rate_limited
                || tries > MAX_NETWORK_RETRIES
                || !self.pace.can_wait(wait)
            {
                return Ok(read);
            }
            tokio::time::sleep(wait).await;
            wait = (wait * 2).min(self.pace.pacing.max_wait);
        }
    }

    async fn read_card(
        &mut self,
        floor_secs: Option<i64>,
        pass: &mut HistoryPass,
    ) -> Result<(), CardReadError> {
        for kind in [CardRecordKind::Authorised, CardRecordKind::Cleared] {
            let mut found: Vec<CardRecord> = Vec::new();
            for page in 1..=MAX_PAGES as u32 {
                let got = self
                    .pace
                    .call(|| {
                        self.client
                            .card_records(self.api_key, self.api_secret, kind, page)
                    })
                    .await?;
                pass.skipped += got.skipped;
                let before_floor = reaches_floor(
                    got.items.iter().map(|record| record.time_ms / 1000),
                    floor_secs,
                );
                merge_by(&mut found, got.items, |record| record.txn_id.clone());
                if !got.has_next || before_floor {
                    break;
                }
                ensure_not_endless(page)?;
            }
            match kind {
                CardRecordKind::Authorised => pass.authorised = found,
                CardRecordKind::Cleared => pass.cleared = found,
            }
        }
        let mut points: Vec<CardPoint> = Vec::new();
        for page in 1..=MAX_PAGES as u32 {
            let got = self
                .pace
                .call(|| self.client.card_points(self.api_key, self.api_secret, page))
                .await?;
            pass.skipped += got.skipped;
            let before_floor = reaches_floor(
                got.items.iter().map(|point| point.time_ms / 1000),
                floor_secs,
            );
            merge_by(&mut points, got.items, |point| point.id.clone());
            if !got.has_next || before_floor {
                break;
            }
            ensure_not_endless(page)?;
        }
        pass.points = points;
        Ok(())
    }

    async fn funding_window(
        &mut self,
        from: i64,
        to: i64,
        skipped: &mut usize,
    ) -> Result<Vec<FundingRow>, CardReadError> {
        let mut rows = Vec::new();
        let mut cursor: Option<String> = None;
        let mut seen = HashSet::new();
        for _ in 0..MAX_PAGES {
            let page = self
                .pace
                .call(|| {
                    self.client.funding_rows(
                        self.api_key,
                        self.api_secret,
                        from,
                        to,
                        cursor.as_deref(),
                    )
                })
                .await?;
            *skipped += page.skipped;
            rows.extend(page.rows);
            match page.next_cursor {
                None => return Ok(rows),
                Some(next) if seen.insert(next.clone()) => cursor = Some(next),
                Some(_) => return Err(endless()),
            }
        }
        Err(endless())
    }

    async fn transfer_window(
        &mut self,
        from: i64,
        to: i64,
    ) -> Result<Vec<InterTransfer>, CardReadError> {
        let (from_ms, to_ms) = (from as u64 * 1000, to as u64 * 1000 + 999);
        let mut moves = Vec::new();
        let mut cursor: Option<String> = None;
        let mut seen = HashSet::new();
        for _ in 0..MAX_PAGES {
            let page = self
                .pace
                .call(|| {
                    self.client.inter_transfer_page(
                        self.api_key,
                        self.api_secret,
                        from_ms,
                        to_ms,
                        cursor.as_deref(),
                    )
                })
                .await?;
            moves.extend(page.items);
            match page.next_cursor {
                None => return Ok(moves),
                Some(next) if seen.insert(next.clone()) => cursor = Some(next),
                Some(_) => return Err(endless()),
            }
        }
        Err(endless())
    }
}

impl Pace {
    /// One request: after the pause, retried with growing waits while that can cure it and the
    /// time cap allows.
    async fn call<T, Fut>(&mut self, mut request: impl FnMut() -> Fut) -> Result<T, CardReadError>
    where
        Fut: std::future::Future<Output = Result<T, CardReadError>>,
    {
        let mut wait = self.pacing.first_wait;
        let mut network_retries = 0;
        loop {
            self.pause().await;
            let failure = match request().await {
                Ok(value) => return Ok(value),
                Err(failure) => failure,
            };
            let may_retry = match failure {
                CardReadError::RateLimited => true,
                CardReadError::Failed(Error::Network(_)) => {
                    network_retries += 1;
                    network_retries <= MAX_NETWORK_RETRIES
                }
                _ => false,
            };
            if !may_retry || !self.can_wait(wait) {
                return Err(failure);
            }
            tokio::time::sleep(wait).await;
            wait = (wait * 2).min(self.pacing.max_wait);
        }
    }

    async fn pause(&mut self) {
        if self.asked {
            tokio::time::sleep(self.pacing.gap).await;
        }
        self.asked = true;
    }

    fn can_wait(&self, wait: Duration) -> bool {
        self.started.elapsed() + wait <= self.pacing.budget
    }
}

/// The windows `[from, to]` (seconds) the Funding and transfer lists are read in: each shorter than
/// a week and longer than a second, newest first, together covering `[from, to]`.
pub(crate) fn weekly_windows(from_secs: i64, to_secs: i64) -> Vec<(i64, i64)> {
    let mut windows = Vec::new();
    let mut end = to_secs.max(from_secs + 1);
    loop {
        let start = (end - WINDOW_SPAN_SECS).max(from_secs).min(end - 1);
        windows.push((start, end));
        if start <= from_secs {
            return windows;
        }
        end = start - 1;
    }
}

/// Whether a row was created after `read_to_secs`: a movement that happened while the pass ran,
/// which a balance read since may already include and the history does not.
pub fn moved_after(rows: &[FundingRow], read_to_secs: i64) -> bool {
    rows.iter().any(|row| row.time_secs > read_to_secs)
}

/// Whether a page lies wholly before the floor: a list newest first needs no more pages. An empty
/// page, or no floor, never says so.
fn reaches_floor(times_secs: impl Iterator<Item = i64>, floor_secs: Option<i64>) -> bool {
    let Some(floor) = floor_secs else {
        return false;
    };
    let mut any = false;
    for time in times_secs {
        any = true;
        if time >= floor {
            return false;
        }
    }
    any
}

fn merge_by<T, K: std::hash::Hash + Eq>(into: &mut Vec<T>, more: Vec<T>, key: impl Fn(&T) -> K) {
    let mut have: HashSet<K> = into.iter().map(&key).collect();
    for item in more {
        if have.insert(key(&item)) {
            into.push(item);
        }
    }
}

fn endless() -> CardReadError {
    CardReadError::Failed(Error::Network("bybit: a list does not end".into()))
}

fn ensure_not_endless(page: u32) -> Result<(), CardReadError> {
    if page as usize >= MAX_PAGES {
        return Err(endless());
    }
    Ok(())
}

#[cfg(test)]
mod tests;
