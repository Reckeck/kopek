//! What crosses between the notification snapshot and the Android plugin
//! that fires notices while the app is closed (`crates/plugin-notify`): the
//! plan going out, the journal of shown notices coming back. Pure, so the
//! host tests it; the calls themselves are in `platform_notify.rs`.

use std::collections::HashSet;

use kopek_model::{NoticeCategory, NoticeRecord};
use kopek_reports::notify_snapshot::NotificationSnapshot;
use tauri_plugin_notify::{BgChannel, BgNotice, BgPlan, BgShown, PLAN_VERSION};

use crate::notify_store::NotifyMemory;

/// Nothing older is put into a plan; the unlocked sweep has the same limit
/// (`kopek_planning::notifications`).
const STALE_SECS: i64 = 7 * 86_400;

/// The Android notification channel of the notices.
const CHANNEL_ID: &str = "kopek-notices";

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
/// no notice left): the plan is then disarmed.
pub fn plan(
    snapshot: &NotificationSnapshot,
    shown: &HashSet<String>,
    logged: &HashSet<String>,
    now: i64,
    ru: bool,
) -> Option<BgPlan> {
    let notices: Vec<BgNotice> = snapshot
        .deliverable(now, shown, logged, STALE_SECS)
        .into_iter()
        .filter_map(|notice| {
            Some(BgNotice {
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
    Some(BgPlan {
        version: PLAN_VERSION,
        vault_id: snapshot.vault_id.clone(),
        written_at_ms: now.saturating_mul(1000),
        channel: BgChannel {
            id: CHANNEL_ID.into(),
            name: text("Напоминания и платежи", "Reminders and payments"),
            description: text(
                "Напоминания, платежи и автоматизации, в том числе когда приложение закрыто",
                "Reminders, payments and automations, also while the app is closed",
            ),
        },
        summary_title: "Kopek".into(),
        summary_body: text(
            "Ещё уведомлений, пока приложение было закрыто: {count}",
            "More notices while the app was closed: {count}",
        ),
        notices,
    })
}

/// The journal entries as records of the notice log. An entry of a category
/// this build does not know is dropped.
pub fn records(shown: Vec<BgShown>) -> Vec<NoticeRecord> {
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

    fn entry(key: &str, category: &str) -> BgShown {
        BgShown {
            key: key.into(),
            category: category.into(),
            title: "Reminder".into(),
            body: "Pay".into(),
            link: Some(kopek_base::routes::BILLS_REMINDERS.into()),
            at: "2026-12-25T10:00:00Z".into(),
            delivered_at: "2026-12-25T10:00:03Z".into(),
        }
    }

    #[test]
    fn a_plan_carries_what_may_be_shown_with_its_moment_in_milliseconds() {
        let snap = snapshot(vec![
            scheduled("loan", "2026-12-25T10:00:00Z", NoticeCategory::Loan),
            scheduled("later", "2026-12-26T10:00:00Z", NoticeCategory::PriceAlert),
        ]);
        let plan = plan(&snap, &HashSet::new(), &HashSet::new(), NOW, false).expect("a plan");
        assert_eq!(plan.version, PLAN_VERSION);
        assert_eq!(plan.vault_id, "vault");
        assert_eq!(plan.notices.len(), 2);
        assert_eq!(plan.notices[0].category, "loan");
        assert_eq!(plan.notices[0].at_ms, NOW * 1000);
        assert_eq!(plan.notices[1].category, "price_alert");
        assert!(plan.summary_body.contains("{count}"));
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
