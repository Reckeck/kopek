use super::*;

const NOW: i64 = 1_790_000_000;
const DAY: i64 = 86_400;

fn iso(secs: i64) -> String {
    kopek_base::calendar::iso(secs)
}

fn done(end: i64, start: i64, card: bool) -> HistoryMemory {
    HistoryMemory {
        tried_secs: end,
        end_secs: Some(end),
        start_secs: start,
        card_read: card,
    }
}

#[test]
fn the_first_pass_goes_back_to_since_else_a_year() {
    let first = plan(None, None, NOW);
    assert_eq!(first.from_secs, NOW - 365 * DAY);
    assert!(!first.card_known);
    let dated = plan(None, Some(&iso(NOW - 40 * DAY)), NOW);
    assert_eq!(dated.from_secs, NOW - 40 * DAY);
    assert_eq!(dated.full_from_secs, dated.from_secs);
    assert_eq!(dated.to_secs, NOW);
}

#[test]
fn a_later_pass_starts_three_days_before_the_last_complete_end() {
    let kept = done(NOW - DAY, NOW - 365 * DAY, true);
    let next = plan(Some(&kept), None, NOW);
    assert_eq!(next.from_secs, NOW - 4 * DAY);
    assert!(next.card_known);
    assert_eq!(next.full_from_secs, NOW - 365 * DAY);
}

#[test]
fn an_earlier_since_reads_the_whole_history_again() {
    let kept = done(NOW - DAY, NOW - 40 * DAY, true);
    let same = plan(Some(&kept), Some(&iso(NOW - 40 * DAY)), NOW);
    assert!(same.card_known && same.from_secs == NOW - 4 * DAY);
    let later = plan(Some(&kept), Some(&iso(NOW - 2 * DAY)), NOW);
    assert_eq!(later.from_secs, NOW - 2 * DAY, "a later since only narrows");
    let earlier = plan(Some(&kept), Some(&iso(NOW - 90 * DAY)), NOW);
    assert_eq!(earlier.from_secs, NOW - 90 * DAY);
    assert!(
        !earlier.card_known,
        "every page of the card is read again too"
    );
}

#[test]
fn a_card_that_was_not_read_before_is_not_known() {
    let kept = done(NOW - DAY, NOW - 365 * DAY, false);
    let next = plan(Some(&kept), None, NOW);
    assert!(!next.card_known);
    assert_eq!(next.from_secs, NOW - 4 * DAY);
    assert_eq!(next.full_from_secs, NOW - 365 * DAY);
}

#[test]
fn an_attempt_without_a_complete_pass_starts_from_the_beginning() {
    let tried = after_attempt(None, NOW - 30 * DAY, NOW);
    assert_eq!(tried.end_secs, None);
    assert_eq!(
        plan(Some(&tried), Some(&iso(NOW - 30 * DAY)), NOW).from_secs,
        NOW - 30 * DAY
    );
}

#[test]
fn a_manual_pass_is_always_due_and_a_background_one_once_an_hour() {
    let kept = HistoryMemory {
        tried_secs: NOW - 59 * 60,
        ..done(NOW - 59 * 60, NOW - DAY, true)
    };
    assert!(due(Some(&kept), true, NOW));
    assert!(!due(Some(&kept), false, NOW));
    assert!(due(Some(&kept), false, NOW + 2 * 60));
    assert!(due(None, false, NOW));
}

#[test]
fn a_complete_pass_moves_the_end_and_never_shortens_the_reach() {
    let before = done(NOW - 5 * DAY, NOW - 100 * DAY, true);
    let after = after_complete_pass(Some(&before), NOW - 8 * DAY, NOW, true, NOW);
    assert_eq!(after.end_secs, Some(NOW));
    assert_eq!(after.start_secs, NOW - 100 * DAY);
    let earlier = after_complete_pass(Some(&before), NOW - 200 * DAY, NOW, false, NOW);
    assert_eq!(earlier.start_secs, NOW - 200 * DAY);
    assert!(!earlier.card_read);
}

#[test]
fn the_memory_round_trips_and_an_unchanged_one_is_no_change() {
    let mut doc = VaultDoc::default();
    let kept = done(NOW, NOW - 9 * DAY, true);
    assert_eq!(memory_of(&doc, "acc"), None);
    assert!(remember(&mut doc, "acc", &kept, &iso(NOW)));
    assert_eq!(memory_of(&doc, "acc"), Some(kept));
    assert!(
        !remember(&mut doc, "acc", &kept, &iso(NOW + 5)),
        "the same record changes nothing"
    );
    assert_eq!(doc.crypto_cursors[0].updated_at, iso(NOW));
    let none_yet = after_attempt(None, NOW - DAY, NOW);
    assert!(remember(&mut doc, "acc", &none_yet, &iso(NOW)));
    assert_eq!(memory_of(&doc, "acc"), Some(none_yet));
    doc.crypto_cursors[0].cursor = Some("garbage".into());
    assert_eq!(memory_of(&doc, "acc"), None);
}
