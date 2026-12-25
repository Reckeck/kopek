//! What crosses between the notification snapshot and the Android plugin
//! that fires notices while the app is closed (`crates/plugin-notify`): the
//! plan going out, the journal of shown notices coming back. Pure and free of
//! the plugin's types, so the host tests it; the calls themselves are in
//! `platform_notify.rs`.

use std::collections::HashSet;

use kopek_model::{NoticeCategory, NoticeRecord};
use kopek_planning::notifications::REMINDER_STALE_SECS;
use kopek_reports::notify_snapshot::NotificationSnapshot;

use crate::notify_store::NotifyMemory;

/// The Android notification channel of the notices.
const CHANNEL_ID: &str = "kopek-notices";

/// One notice Android may show.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlanNotice {
    pub key: String,
    /// The serde name of the `NoticeCategory`.
    pub category: String,
    pub title: String,
    pub body: String,
    pub link: Option<String>,
    pub at: String,
    pub at_ms: i64,
}

/// What Android may show while the vault is locked.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlanDraft {
    pub vault_id: String,
    pub written_at_ms: i64,
    pub channel_id: String,
    pub channel_name: String,
    pub channel_description: String,
    pub summary_title: String,
    /// `{count}` stands for the number of notices the summary replaces.
    pub summary_body: String,
    /// What a locked screen shows instead of a body.
    pub hidden_body: String,
    pub notices: Vec<PlanNotice>,
}

/// A notice Android showed, as its journal hands it back.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ShownEntry {
    pub key: String,
    pub category: String,
    pub title: String,
    pub body: String,
    pub link: Option<String>,
    pub at: String,
    pub delivered_at: String,
}

/// What to do with Android's plan after a look at the snapshot.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PlanStep {
    /// Android holds this very plan already.
    Keep,
    /// Hand the plan over; the number is its digest, kept once it is armed.
    Arm(Box<PlanDraft>, u64),
    /// Nothing may fire: take the plan away.
    Disarm,
}

fn category_name(category: NoticeCategory) -> Option<String> {
    match serde_json::to_value(category) {
        Ok(serde_json::Value::String(name)) => Some(name),
        _ => None,
    }
}

fn category_of(name: &str) -> Option<NoticeCategory> {
    serde_json::from_value(serde_json::Value::String(name.to_string())).ok()
}

/// The plan Android may fire from: what the snapshot holds, minus what was
/// shown while locked, what the vault's log already has and what is stale.
/// `None` when there is nothing to fire (a sync client, system notices off,
/// no notice left).
pub fn plan(
    snapshot: &NotificationSnapshot,
    shown: &HashSet<String>,
    logged: &HashSet<String>,
    now: i64,
    ru: bool,
) -> Option<PlanDraft> {
    let notices: Vec<PlanNotice> = snapshot
        .deliverable(now, shown, logged, REMINDER_STALE_SECS)
        .into_iter()
        .filter_map(|notice| {
            Some(PlanNotice {
                at_ms: kopek_base::time::unix_secs(&notice.at)?.checked_mul(1000)?,
                category: category_name(notice.category)?,
                key: notice.key,
                title: notice.title,
                body: notice.body,
                link: notice.link,
                at: notice.at,
            })
        })
        .collect();
    if notices.is_empty() {
        return None;
    }
    let text = |russian: &str, english: &str| if ru { russian } else { english }.to_string();
    Some(PlanDraft {
        vault_id: snapshot.vault_id.clone(),
        written_at_ms: now.saturating_mul(1000),
        channel_id: CHANNEL_ID.into(),
        channel_name: text("Напоминания и платежи", "Reminders and payments"),
        channel_description: text(
            "Напоминания, платежи и автоматизации, в том числе когда приложение закрыто",
            "Reminders, payments and automations, also while the app is closed",
        ),
        summary_title: "Kopek".into(),
        summary_body: text(
            "Ещё уведомлений, пока приложение было закрыто: {count}",
            "More notices while the app was closed: {count}",
        ),
        hidden_body: snapshot.hidden_body.clone(),
        notices,
    })
}

/// What a plan says, without when it was written: two plans with one digest
/// fire the same notices. FNV-1a, so the kept number means the same in every
/// build.
pub fn digest(plan: &PlanDraft) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    let mut feed = |text: &str| {
        for byte in text.bytes().chain(std::iter::once(0xff)) {
            hash ^= u64::from(byte);
            hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
        }
    };
    for text in [
        &plan.vault_id,
        &plan.channel_id,
        &plan.channel_name,
        &plan.channel_description,
        &plan.summary_title,
        &plan.summary_body,
        &plan.hidden_body,
    ] {
        feed(text);
    }
    for notice in &plan.notices {
        for text in [
            &notice.key,
            &notice.category,
            &notice.title,
            &notice.body,
            &notice.at,
        ] {
            feed(text);
        }
        feed(notice.link.as_deref().unwrap_or(""));
    }
    hash
}

/// Whether Android's plan still says what the app would hand it now. The log
/// counts: a notice told and logged while the vault was open must leave the
/// plan, or Android would tell it again after the app is killed. `force`
/// (the vault is being locked) hands the plan over whatever Android holds.
pub fn next_step(
    memory: &NotifyMemory,
    logged: &HashSet<String>,
    now: i64,
    ru: bool,
    force: bool,
) -> PlanStep {
    let shown: HashSet<String> = memory
        .shown
        .iter()
        .map(|record| record.key.clone())
        .collect();
    // Without a kept snapshot nothing is merged after a kill: no plan either.
    let draft = memory
        .snapshot
        .as_ref()
        .filter(|_| memory.persistent)
        .and_then(|snapshot| plan(snapshot, &shown, logged, now, ru));
    match draft {
        Some(draft) => {
            let digest = digest(&draft);
            if !force && memory.armed && memory.plan_digest == Some(digest) {
                PlanStep::Keep
            } else {
                PlanStep::Arm(Box::new(draft), digest)
            }
        }
        None if memory.armed || force => PlanStep::Disarm,
        None => PlanStep::Keep,
    }
}

/// The journal entries as records of the notice log. An entry of a category
/// this build does not know is dropped.
pub fn records(shown: Vec<ShownEntry>) -> Vec<NoticeRecord> {
    shown
        .into_iter()
        .filter_map(|entry| {
            Some(NoticeRecord {
                category: category_of(&entry.category)?,
                key: entry.key,
                title: entry.title,
                body: entry.body,
                link: entry
                    .link
                    .filter(|link| kopek_base::routes::is_known_link(link)),
                at: entry.at,
                delivered_at: entry.delivered_at,
                read: false,
            })
        })
        .collect()
}

/// Take what Android showed into `shown`, each key once; what was new comes
/// back (for the bell). Taking the same journal twice adds nothing.
pub fn drain_into(memory: &mut NotifyMemory, records: Vec<NoticeRecord>) -> Vec<NoticeRecord> {
    let mut fresh = Vec::new();
    for record in records {
        if memory.shown.iter().any(|kept| kept.key == record.key) {
            continue;
        }
        memory.shown.push(record.clone());
        fresh.push(record);
    }
    fresh
}

/// Java's `String.hashCode()`: over UTF-16 units, wrapping in 32 bits.
pub fn java_hash(text: &str) -> i32 {
    text.encode_utf16().fold(0i32, |hash, unit| {
        hash.wrapping_mul(31).wrapping_add(i32::from(unit))
    })
}

#[cfg(test)]
mod tests {
    use kopek_reports::notify_snapshot::ScheduledNotice;

    use super::*;

    const NOW: i64 = 1_798_192_800; // 2026-12-25T10:00:00Z

    fn scheduled(id: &str, at: &str, category: NoticeCategory) -> ScheduledNotice {
        ScheduledNotice {
            key: format!("reminder:{id}:{at}"),
            category,
            title: "Reminder".into(),
            body: format!("Pay {id}"),
            link: Some(kopek_base::routes::BILLS_REMINDERS.into()),
            at: at.into(),
        }
    }

    fn snapshot(notices: Vec<ScheduledNotice>) -> NotificationSnapshot {
        NotificationSnapshot {
            vault_id: "vault".into(),
            system: true,
            notices,
            hidden_body: "Details after unlocking".into(),
            ..NotificationSnapshot::default()
        }
    }

    fn memory(notices: Vec<ScheduledNotice>) -> NotifyMemory {
        NotifyMemory {
            snapshot: Some(snapshot(notices)),
            persistent: true,
            ..NotifyMemory::default()
        }
    }

    fn entry(key: &str, category: &str) -> ShownEntry {
        ShownEntry {
            key: key.into(),
            category: category.into(),
            title: "Reminder".into(),
            body: "Pay".into(),
            link: Some(kopek_base::routes::BILLS_REMINDERS.into()),
            at: "2026-12-25T10:00:00Z".into(),
            delivered_at: "2026-12-25T10:00:03Z".into(),
        }
    }

    /// What `platform_notify` does with a step, without Android.
    fn apply(memory: &mut NotifyMemory, step: &PlanStep) {
        match step {
            PlanStep::Keep => {}
            PlanStep::Arm(_, digest) => {
                memory.armed = true;
                memory.plan_digest = Some(*digest);
            }
            PlanStep::Disarm => {
                memory.armed = false;
                memory.plan_digest = None;
            }
        }
    }

    #[test]
    fn a_plan_carries_what_may_be_shown_with_its_moment_in_milliseconds() {
        let snap = snapshot(vec![
            scheduled("loan", "2026-12-25T10:00:00Z", NoticeCategory::Loan),
            scheduled("later", "2026-12-26T10:00:00Z", NoticeCategory::PriceAlert),
        ]);
        let plan = plan(&snap, &HashSet::new(), &HashSet::new(), NOW, false).expect("a plan");
        assert_eq!(plan.vault_id, "vault");
        assert_eq!(plan.notices.len(), 2);
        assert_eq!(plan.notices[0].category, "loan");
        assert_eq!(plan.notices[0].at_ms, NOW * 1000);
        assert_eq!(plan.notices[1].category, "price_alert");
        assert!(plan.summary_body.contains("{count}"));
        assert_eq!(plan.hidden_body, "Details after unlocking");
    }

    #[test]
    fn hidden_details_never_reach_the_plan() {
        let mut snap = snapshot(vec![scheduled(
            "loan",
            "2026-12-25T10:00:00Z",
            NoticeCategory::Loan,
        )]);
        snap.hide_details = true;
        let plan = plan(&snap, &HashSet::new(), &HashSet::new(), NOW, false).expect("a plan");
        assert_eq!(plan.notices[0].body, "Details after unlocking");
    }

    #[test]
    fn nothing_to_fire_is_no_plan() {
        let notice = scheduled("one", "2026-12-25T10:00:00Z", NoticeCategory::Reminder);
        let none = HashSet::new();

        let mut client = snapshot(vec![notice.clone()]);
        client.role_client = true;
        assert_eq!(plan(&client, &none, &none, NOW, false), None);

        let mut silent = snapshot(vec![notice.clone()]);
        silent.system = false;
        assert_eq!(plan(&silent, &none, &none, NOW, false), None);

        let logged = HashSet::from([notice.key.clone()]);
        assert_eq!(
            plan(&snapshot(vec![notice]), &none, &logged, NOW, false),
            None
        );
    }

    #[test]
    fn the_same_plan_is_handed_over_once() {
        let mut memory = memory(vec![scheduled(
            "one",
            "2026-12-26T10:00:00Z",
            NoticeCategory::Reminder,
        )]);
        let none = HashSet::new();

        let first = next_step(&memory, &none, NOW, false, false);
        assert!(matches!(first, PlanStep::Arm(..)));
        apply(&mut memory, &first);

        // A minute later: written at another moment, the same notices.
        assert_eq!(
            next_step(&memory, &none, NOW + 60, false, false),
            PlanStep::Keep
        );
        // Locking hands it over again whatever Android holds.
        assert!(matches!(
            next_step(&memory, &none, NOW + 60, false, true),
            PlanStep::Arm(..)
        ));
    }

    /// The snapshot is the same, but the vault told a reminder itself and
    /// logged it: Android must not tell it again after the app is killed.
    #[test]
    fn a_key_logged_after_the_last_push_leaves_the_next_plan() {
        let told = scheduled("told", "2026-12-25T10:00:00Z", NoticeCategory::Reminder);
        let ahead = scheduled("ahead", "2026-12-26T10:00:00Z", NoticeCategory::Reminder);
        let mut memory = memory(vec![told.clone(), ahead.clone()]);

        let first = next_step(&memory, &HashSet::new(), NOW, false, false);
        apply(&mut memory, &first);

        let logged = HashSet::from([told.key.clone()]);
        let PlanStep::Arm(plan, _) = next_step(&memory, &logged, NOW + 60, false, false) else {
            panic!("the plan Android holds still has the logged notice");
        };
        let keys: Vec<&str> = plan
            .notices
            .iter()
            .map(|notice| notice.key.as_str())
            .collect();
        assert_eq!(keys, vec![ahead.key.as_str()]);
    }

    #[test]
    fn a_plan_with_nothing_left_is_taken_away_once() {
        let only = scheduled("only", "2026-12-25T10:00:00Z", NoticeCategory::Reminder);
        let mut memory = memory(vec![only.clone()]);
        let first = next_step(&memory, &HashSet::new(), NOW, false, false);
        apply(&mut memory, &first);

        let logged = HashSet::from([only.key]);
        let step = next_step(&memory, &logged, NOW + 60, false, false);
        assert_eq!(step, PlanStep::Disarm);
        apply(&mut memory, &step);
        assert_eq!(
            next_step(&memory, &logged, NOW + 120, false, false),
            PlanStep::Keep
        );
    }

    #[test]
    fn a_snapshot_that_cannot_be_kept_arms_nothing() {
        let mut memory = memory(vec![scheduled(
            "one",
            "2026-12-26T10:00:00Z",
            NoticeCategory::Reminder,
        )]);
        memory.persistent = false;
        assert_eq!(
            next_step(&memory, &HashSet::new(), NOW, false, false),
            PlanStep::Keep
        );
    }

    #[test]
    fn a_journal_entry_becomes_an_unread_record() {
        let records = records(vec![entry("one", "loan")]);
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].category, NoticeCategory::Loan);
        assert_eq!(records[0].delivered_at, "2026-12-25T10:00:03Z");
        assert!(!records[0].read);
    }

    #[test]
    fn an_unknown_category_or_link_does_not_panic() {
        let mut odd = entry("odd", "reminder");
        odd.link = Some("no-such-page".into());
        let records = records(vec![entry("new", "from_a_newer_build"), odd]);
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].key, "odd");
        assert_eq!(records[0].link, None);
    }

    /// Values of `"…".hashCode()` on the JVM.
    #[test]
    fn the_notice_id_is_javas_string_hash() {
        assert_eq!(java_hash(""), 0);
        assert_eq!(java_hash("abc"), 96_354);
        assert_eq!(java_hash("reminder:one:2026-12-25T10:00:00Z"), -45_715_385);
        assert_eq!(java_hash("Привет"), 1_177_014_952);
    }

    /// A crash between the save and the ack hands the same journal over again.
    #[test]
    fn draining_the_same_journal_twice_adds_each_notice_once() {
        let mut memory = NotifyMemory::default();
        let journal = vec![entry("one", "reminder"), entry("two", "loan")];

        let first = drain_into(&mut memory, records(journal.clone()));
        let second = drain_into(&mut memory, records(journal));

        assert_eq!(first.len(), 2);
        assert!(second.is_empty());
        assert_eq!(memory.shown.len(), 2);
    }
}
