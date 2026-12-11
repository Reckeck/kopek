//! Every value here is invented.

use super::tests::{amount, bybit, deposit, events_of, file_bytes, held, paid_rows, record};
use super::*;
use crate::cryptotrack::exchange_sync::root_of;
use crate::cryptotrack::exchange_sync::{new_run, note_empty_run};
use crate::cryptotrack::service::exchange_window::memory_of;
use crate::cryptotrack::sources::bybit;
use crate::exchange::HistoryPass;
use crate::model::vault::{ImportRun, ImportSource};
use kopek_model::{CardSide, FundingRow, ImportNotRead};

const T0: i64 = 1_767_225_600;
const DAY: i64 = 86_400;

fn pass(card_access: bool, funding: Vec<FundingRow>, from: i64, to: i64) -> HistoryPass {
    HistoryPass {
        card_access,
        funding,
        from_secs: from,
        to_secs: to,
        ..HistoryPass::default()
    }
}

fn card_pass(
    card_access: bool,
    authorised: Vec<kopek_model::CardRecord>,
    funding: Vec<FundingRow>,
) -> HistoryPass {
    HistoryPass {
        authorised,
        ..pass(card_access, funding, T0 - 30 * DAY, T0 + 30 * DAY)
    }
}

fn account_of(vault: &Session, wallet: &str) -> String {
    bybit::account_id_for(&root_of(&vault.books(), wallet))
}

#[test]
fn the_first_window_reaches_back_to_since_or_a_year_and_a_later_one_starts_three_days_before_the_end()
 {
    let (_dir, mut vault, wallet) = bybit();
    let now = T0 + 100 * DAY;
    let first = history_plan(&mut vault, &wallet, true, now)
        .unwrap()
        .unwrap();
    assert_eq!(first.from_secs, now - 365 * DAY);
    assert!(!first.card_known);

    store_history_pass(
        &mut vault,
        &wallet,
        pass(true, vec![], first.from_secs, now),
        now,
    )
    .unwrap();
    let later = now + 2 * DAY;
    let next = history_plan(&mut vault, &wallet, true, later)
        .unwrap()
        .unwrap();
    assert_eq!(next.from_secs, now - 3 * DAY);
    assert!(next.card_known);
    assert_eq!(next.to_secs, later);

    super::tests::set_settings(&mut vault, &wallet, |settings| {
        settings.since = Some(crate::calendar::iso(now - 500 * DAY));
    });
    let earlier = history_plan(&mut vault, &wallet, true, later)
        .unwrap()
        .unwrap();
    assert_eq!(
        earlier.from_secs,
        now - 500 * DAY,
        "an earlier since reads back again"
    );
    assert!(!earlier.card_known);
}

#[test]
fn a_background_pass_waits_an_hour_for_the_wallet_and_a_manual_one_never_does() {
    let (_dir, mut vault, wallet) = bybit();
    let now = T0;
    assert!(
        history_plan(&mut vault, &wallet, false, now)
            .unwrap()
            .is_some()
    );
    assert!(
        history_plan(&mut vault, &wallet, false, now + 59 * 60)
            .unwrap()
            .is_none()
    );
    assert!(
        history_plan(&mut vault, &wallet, true, now + 60)
            .unwrap()
            .is_some()
    );
    assert!(
        history_plan(&mut vault, &wallet, false, now + 59 * 60 + 61)
            .unwrap()
            .is_none(),
        "counted from the last attempt, the manual one too"
    );
    assert!(
        history_plan(&mut vault, &wallet, false, now + 60 * 60 + 61)
            .unwrap()
            .is_some()
    );
}

#[test]
fn a_pass_that_never_reached_its_end_stores_and_remembers_no_end() {
    let (_dir, mut vault, wallet) = bybit();
    history_plan(&mut vault, &wallet, true, T0)
        .unwrap()
        .unwrap();
    let outcome = HistoryOutcome::incomplete();
    assert!(outcome.stored.is_none() && !outcome.complete);
    assert!(vault.doc.crypto_events.is_empty());
    let account = account_of(&vault, &wallet);
    assert_eq!(memory_of(&vault.doc, &account).unwrap().end_secs, None);
    let again = history_plan(&mut vault, &wallet, true, T0 + 10)
        .unwrap()
        .unwrap();
    assert_eq!(
        again.from_secs,
        T0 + 10 - 365 * DAY,
        "the next pass starts from the beginning"
    );
}

#[test]
fn without_card_access_the_card_rows_are_plain_moves_and_a_key_with_access_claims_them() {
    let (_dir, mut vault, wallet) = bybit();
    let mut funding = vec![deposit("d-1", "USDT", "100", T0 - DAY)];
    funding.extend(paid_rows("p", "USDT", "10.00", T0));

    let blind = store_history_pass(
        &mut vault,
        &wallet,
        card_pass(false, vec![], funding.clone()),
        T0 + 60 * DAY,
    )
    .unwrap();
    assert_eq!(blind.not_read, vec![ImportNotRead::CardAccess]);
    assert!(blind.complete);
    assert_eq!(events_of(&vault, "card:").len(), 0);
    assert!(
        !events_of(&vault, "card-move:").is_empty(),
        "the balance is right without the purchase"
    );
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("90")));
    let account = account_of(&vault, &wallet);
    assert!(!memory_of(&vault.doc, &account).unwrap().card_read);

    let sighted = store_history_pass(
        &mut vault,
        &wallet,
        card_pass(
            true,
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            funding,
        ),
        T0 + 60 * DAY,
    )
    .unwrap();
    assert!(sighted.not_read.is_empty());
    assert_eq!(events_of(&vault, "card:").len(), 1);
    assert!(
        events_of(&vault, "card-move:").is_empty(),
        "the purchase claimed its rows"
    );
    assert_eq!(
        held(&vault, &wallet, "USDT"),
        Some(amount("90")),
        "counted once"
    );
    assert!(memory_of(&vault.doc, &account).unwrap().card_read);
}

#[test]
fn a_key_that_loses_card_access_does_not_count_the_purchases_twice() {
    let (_dir, mut vault, wallet) = bybit();
    let mut funding = vec![deposit("d-1", "USDT", "100", T0 - DAY)];
    funding.extend(paid_rows("p", "USDT", "10.00", T0));
    store_history_pass(
        &mut vault,
        &wallet,
        card_pass(
            true,
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            funding.clone(),
        ),
        T0 + 60 * DAY,
    )
    .unwrap();
    let again = store_history_pass(
        &mut vault,
        &wallet,
        card_pass(false, vec![], funding),
        T0 + 60 * DAY,
    )
    .unwrap();
    assert_eq!(again.not_read, vec![ImportNotRead::CardAccess]);
    assert_eq!(events_of(&vault, "card:").len(), 1);
    assert!(events_of(&vault, "card-move:").is_empty());
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("90")));
}

#[test]
fn rows_that_could_not_be_understood_block_the_comparison_but_the_rest_is_stored() {
    let (_dir, mut vault, wallet) = bybit();
    let mut partial = pass(
        true,
        vec![deposit("d-1", "USDT", "5", T0)],
        T0 - DAY,
        T0 + DAY,
    );
    partial.skipped = 2;
    let outcome = store_history_pass(&mut vault, &wallet, partial, T0 + 60 * DAY).unwrap();
    assert!(!outcome.complete);
    assert_eq!(outcome.not_read, vec![ImportNotRead::RowsSkipped]);
    assert_eq!(outcome.stored.unwrap().moves, 1);
}

fn a_run(vault: &mut Session, wallet: &str) -> ImportRun {
    let run = new_run(wallet, ImportSource::Manual, T0);
    note_empty_run(&mut vault.doc, run.clone());
    run
}

#[test]
fn a_pass_that_brought_nothing_writes_nothing_and_a_pass_that_did_is_counted_and_written() {
    let (dir, mut vault, wallet) = bybit();
    let funding = vec![deposit("d-1", "USDT", "100", T0 - DAY)];
    let now = T0 + 60 * DAY;

    let run = a_run(&mut vault, &wallet);
    let first = store_history_pass(
        &mut vault,
        &wallet,
        pass(true, funding.clone(), T0 - 5 * DAY, T0 + DAY),
        now,
    )
    .unwrap();
    let done = finish_import_run(
        &mut vault,
        run,
        PassEnd {
            history: first,
            ..PassEnd::default()
        },
    )
    .unwrap();
    assert_eq!(
        done.confirmed, 1,
        "the new operation is what the notice counts"
    );
    assert_eq!(done.history.unwrap().moves, 1);
    assert_eq!(vault.doc.import_runs.last().unwrap().confirmed, 1);
    let written = file_bytes(&dir);

    let idle_run = a_run(&mut vault, &wallet);
    let second = store_history_pass(
        &mut vault,
        &wallet,
        pass(true, funding, T0 - 5 * DAY, T0 + DAY),
        now + 600,
    )
    .unwrap();
    let idle = finish_import_run(
        &mut vault,
        idle_run,
        PassEnd {
            history: HistoryOutcome {
                not_read: vec![ImportNotRead::CardAccess],
                ..second
            },
            balance_not_read: vec![ImportNotRead::BalancesPartial, ImportNotRead::CardAccess],
            ..PassEnd::default()
        },
    )
    .unwrap();
    assert_eq!(idle.confirmed, 0);
    assert_eq!(
        idle.not_read,
        vec![ImportNotRead::CardAccess, ImportNotRead::BalancesPartial]
    );
    assert_eq!(
        file_bytes(&dir),
        written,
        "nothing was written for a pass that brought nothing"
    );
}

#[test]
fn corrections_that_changed_count_as_operations_and_the_left_out_coins_are_kept() {
    let (_dir, mut vault, wallet) = bybit();
    let run = a_run(&mut vault, &wallet);
    let end = PassEnd {
        history: HistoryOutcome {
            stored: Some(HistoryStored::default()),
            complete: true,
            ..HistoryOutcome::default()
        },
        reconciled: Some(ModuleReconciled {
            openings: 2,
            differences: 1,
            left_out: vec!["BTC".into()],
            changed: true,
        }),
        ..PassEnd::default()
    };
    let done = finish_import_run(&mut vault, run, end).unwrap();
    assert_eq!(done.confirmed, 3);
    assert_eq!(done.reconcile_left_out, vec!["BTC".to_string()]);
    let history = done.history.unwrap();
    assert_eq!((history.openings, history.differences), (2, 1));

    let unchanged = a_run(&mut vault, &wallet);
    let same = finish_import_run(
        &mut vault,
        unchanged,
        PassEnd {
            reconciled: Some(ModuleReconciled {
                openings: 0,
                differences: 1,
                ..ModuleReconciled::default()
            }),
            ..PassEnd::default()
        },
    )
    .unwrap();
    assert_eq!(
        same.confirmed, 0,
        "a difference that came back equal is not news"
    );
}

fn empty_sync(vault: &mut Session, wallet: &str, at: i64) -> ImportRun {
    crate::usecases::cryptotrack::exchange_sync::sync_exchange(
        vault,
        wallet,
        Vec::new(),
        ImportSource::Auto,
        at,
    )
    .unwrap()
}

#[test]
fn a_poll_that_reads_no_history_keeps_what_the_last_pass_knew() {
    let (_dir, mut vault, wallet) = bybit();
    let now = T0 + 60 * DAY;

    let first = empty_sync(&mut vault, &wallet, now);
    let read =
        store_history_pass(&mut vault, &wallet, pass(false, vec![], T0, T0 + DAY), now).unwrap();
    finish_import_run(
        &mut vault,
        first,
        PassEnd {
            history: read,
            ..PassEnd::default()
        },
    )
    .unwrap();
    let kept = vault.doc.import_runs.last().unwrap().clone();
    assert_eq!(kept.not_read, vec![ImportNotRead::CardAccess]);
    assert!(kept.history.is_some());

    // The short poll has nothing new: its empty run replaces the last one (a new id), and
    // `update_run` must still find it.
    let poll = empty_sync(&mut vault, &wallet, now + 600);
    assert_eq!(
        vault.doc.import_runs.len(),
        1,
        "an empty run replaces the empty one"
    );
    assert_ne!(poll.id, kept.id);
    assert_eq!(
        poll.not_read,
        vec![ImportNotRead::CardAccess],
        "carried into the new run"
    );
    assert_eq!(poll.history, kept.history);
    let done = finish_import_run(
        &mut vault,
        poll.clone(),
        PassEnd {
            balance_not_read: vec![ImportNotRead::BalancesPartial],
            ..PassEnd::default()
        },
    )
    .unwrap();
    let shown = vault.doc.import_runs.last().unwrap();
    assert_eq!(shown.id, poll.id, "the refreshed entry is the one updated");
    assert_eq!(
        shown.not_read,
        vec![ImportNotRead::CardAccess, ImportNotRead::BalancesPartial]
    );
    assert_eq!(shown.history, kept.history);
    assert_eq!(done.not_read, shown.not_read);

    // A pass that brings something is pushed, and the next poll carries from it.
    let third = empty_sync(&mut vault, &wallet, now + 1200);
    let read = store_history_pass(
        &mut vault,
        &wallet,
        pass(false, vec![deposit("d-1", "USDT", "5", T0)], T0, T0 + DAY),
        now + 1200,
    )
    .unwrap();
    finish_import_run(
        &mut vault,
        third,
        PassEnd {
            history: read,
            ..PassEnd::default()
        },
    )
    .unwrap();
    let next = empty_sync(&mut vault, &wallet, now + 1800);
    assert_eq!(vault.doc.import_runs.len(), 2);
    assert_eq!(next.history.unwrap().moves, 1);
    assert_eq!(next.not_read, vec![ImportNotRead::CardAccess]);

    // A pass that reads the history again, now with access, clears what is gone.
    let sighted = store_history_pass(
        &mut vault,
        &wallet,
        pass(true, vec![], T0, T0 + DAY),
        now + 1900,
    )
    .unwrap();
    let cleared = finish_import_run(
        &mut vault,
        next,
        PassEnd {
            history: sighted,
            ..PassEnd::default()
        },
    )
    .unwrap();
    assert!(cleared.not_read.is_empty());
}
