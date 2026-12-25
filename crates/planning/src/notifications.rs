//! Notifications (plan §14): what is worth telling the user now, and the log
//! of what was already told. Every notice has a key — its source and the
//! occurrence — so a restart, a second window or the locked-vault scheduler
//! never shows the same one twice. The rules here read a document and take
//! the moment as an argument; the scenarios that log and sweep are in
//! `usecases::planning::notifications`.

use std::collections::HashSet;

use crate::agenda::{UpcomingItem, reminder_is_due, reminder_secs};
use crate::auto_reminders::category_of;
use crate::budget::BudgetStatus;
use kopek_base::Amount;
use kopek_base::calendar;
use kopek_model::ExpectedItem;
use kopek_model::Reminder;
use kopek_model::VaultDoc;
use kopek_model::{MAX_NOTICE_LOG, NoticeCategory, NoticeRecord};
pub use kopek_model::{notice_at, notice_title};

/// A reminder older than this is not announced any more: after a long time
/// away the user gets the list, not a flood.
pub const REMINDER_STALE_SECS: i64 = 7 * 86_400;

/// Share of a budget's limit that warns.
const BUDGET_WARN_PERCENT: i64 = 90;

/// An amount for a notice text: at most two decimals, thousands apart
/// (`22767.9636…` is `22 767,96`, `15000` is `15 000`).
pub fn money_text(amount: Amount, ru: bool) -> String {
    let rounded = amount.0.round_dp(2).normalize().to_string();
    let (sign, digits) = rounded
        .strip_prefix('-')
        .map_or(("", rounded.as_str()), |rest| ("-", rest));
    let (whole, fraction) = digits.split_once('.').unwrap_or((digits, ""));
    let mut grouped = String::new();
    for (index, digit) in whole.chars().enumerate() {
        if index > 0 && (whole.len() - index) % 3 == 0 {
            grouped.push('\u{a0}');
        }
        grouped.push(digit);
    }
    let point = if ru { ',' } else { '.' };
    if fraction.is_empty() {
        format!("{sign}{grouped}")
    } else {
        format!("{sign}{grouped}{point}{fraction:0<2}")
    }
}

/// Whether notices of this kind are wanted at all.
pub fn notices_enabled(doc: &VaultDoc, category: NoticeCategory) -> bool {
    doc.settings.notifications.category(category).enabled
}

/// Every notice shown so far, newest first. A link of an older build to a page merged into another leads to that
/// page now (`routes::current_link`); the log itself keeps what was written.
pub fn notifications(doc: &VaultDoc) -> Vec<NoticeRecord> {
    let mut out = doc.notification_log.clone();
    out.reverse();
    for record in &mut out {
        record.link = record.link.as_deref().map(kopek_base::routes::current_link);
    }
    out
}

pub fn unread_notifications(doc: &VaultDoc) -> u32 {
    doc.notification_log
        .iter()
        .filter(|record| !record.read)
        .count() as u32
}

/// Mark notices of the log read: the ones named, or all of them.
pub fn mark_read(log: &mut [NoticeRecord], keys: Option<&[String]>) {
    for record in log {
        if keys.is_none_or(|keys| keys.contains(&record.key)) {
            record.read = true;
        }
    }
}

/// The records the log does not know yet and that are wanted, each key once.
pub fn fresh_notices(doc: &VaultDoc, records: Vec<NoticeRecord>) -> Vec<NoticeRecord> {
    let mut known: HashSet<String> = doc
        .notification_log
        .iter()
        .map(|record| record.key.clone())
        .collect();
    records
        .into_iter()
        .filter(|record| notices_enabled(doc, record.category))
        .filter(|record| known.insert(record.key.clone()))
        .collect()
}

/// Add notices to the end of the log and drop the oldest past [`MAX_NOTICE_LOG`].
pub fn append_notices(log: &mut Vec<NoticeRecord>, fresh: &[NoticeRecord]) {
    log.extend(fresh.iter().cloned());
    let overflow = log.len().saturating_sub(MAX_NOTICE_LOG);
    log.drain(..overflow);
}

/// Reminders whose time came and that are not stale, as notices.
pub fn reminder_notices(
    reminders: Vec<Reminder>,
    now: i64,
    ru: bool,
    delivered_at: &str,
) -> Vec<NoticeRecord> {
    let mut out = Vec::new();
    for reminder in reminders
        .into_iter()
        .filter(|reminder| reminder_is_due(reminder, now))
    {
        let secs = reminder_secs(&reminder);
        if now - secs > REMINDER_STALE_SECS {
            continue;
        }
        let category = reminder
            .source
            .as_ref()
            .map_or(NoticeCategory::Reminder, |source| category_of(source.kind));
        let at = calendar::iso(secs);
        out.push(notice_at(
            category,
            format!("reminder:{}:{at}", reminder.id),
            notice_title(category, ru),
            reminder.text.clone(),
            Some(format!("open:reminder:{}", reminder.id)),
            at,
            delivered_at.to_string(),
        ));
    }
    out
}

/// Days ahead a planned payment is checked for a shortfall.
pub fn shortfall_lead_days(doc: &VaultDoc) -> u32 {
    let lead = i64::from(
        doc.settings
            .notifications
            .category(NoticeCategory::Shortfall)
            .lead_days,
    );
    lead.clamp(0, 60) as u32
}

/// Planned money going out that the balance will not cover, as notices.
pub fn shortfall_notices(
    items: Vec<UpcomingItem>,
    ru: bool,
    delivered_at: &str,
) -> Vec<NoticeRecord> {
    let mut out = Vec::new();
    for item in items {
        let Some(short) = item.shortfall.filter(|value| value.is_positive()) else {
            continue;
        };
        let code = item
            .asset
            .as_ref()
            .map(|asset| asset.symbol.clone())
            .unwrap_or_default();
        let body = if ru {
            format!("{} ({}): не хватит {short} {code}", item.title, item.date)
        } else {
            format!("{} ({}): {short} {code} short", item.title, item.date)
        };
        out.push(notice_at(
            NoticeCategory::Shortfall,
            format!("shortfall:{:?}:{}:{}", item.kind, item.source_id, item.date),
            notice_title(NoticeCategory::Shortfall, ru),
            body,
            item.store_id
                .map(|id| format!("{}:{id}", kopek_base::routes::WALLET)),
            item.at.clone(),
            delivered_at.to_string(),
        ));
    }
    out
}

/// Budgets near or over their limit, as notices.
pub fn budget_notices(
    statuses: Vec<BudgetStatus>,
    now: i64,
    ru: bool,
    delivered_at: &str,
) -> Vec<NoticeRecord> {
    let mut out = Vec::new();
    let hundred = Amount::new(rust_decimal::Decimal::from(100));
    for status in statuses {
        let percent = (status.used * hundred).round(0);
        let level = if percent >= hundred {
            100
        } else if status.budget.warn
            && percent >= Amount::new(rust_decimal::Decimal::from(BUDGET_WARN_PERCENT))
        {
            BUDGET_WARN_PERCENT
        } else {
            continue;
        };
        let code = status.budget.currency.to_uppercase();
        let (spent, limit, remaining) = (
            money_text(status.spent, ru),
            money_text(status.budget.limit, ru),
            money_text(status.remaining, ru),
        );
        let body = match (level, ru) {
            (100, true) => format!("Лимит превышен: потрачено {spent} из {limit} {code}"),
            (100, false) => format!("Over the limit: {spent} of {limit} {code} spent"),
            (_, true) => format!("Почти исчерпан: {percent}% — осталось {remaining} {code}"),
            (_, false) => format!("Nearly used up: {percent}%, {remaining} {code} left"),
        };
        out.push(notice_at(
            NoticeCategory::Budget,
            format!(
                "budget:{}:{}:{level}",
                status.budget.id, status.period_start
            ),
            notice_title(NoticeCategory::Budget, ru),
            body,
            Some(format!("open:budget:{}", status.budget.id)),
            calendar::iso(now),
            delivered_at.to_string(),
        ));
    }
    out
}

/// Days between two nudges about an item that has not arrived (v34-q5).
pub const EXPECTED_NUDGE_DAYS: i64 = 3;

/// Planned and in-transit money to be told about today (v34-q5, ADR 06): on the first day of the window, then every
/// three days while the item is open. `today` is the user's local day. The key carries the day, so each nudge is
/// logged once.
pub fn expected_notices(
    items: &[ExpectedItem],
    today: chrono::NaiveDate,
    ru: bool,
    delivered_at: &str,
) -> Vec<NoticeRecord> {
    let day = today.format("%Y-%m-%d").to_string();
    items
        .iter()
        .filter(|item| item.state.open())
        .filter_map(|item| {
            let earliest = chrono::NaiveDate::parse_from_str(&item.earliest, "%Y-%m-%d").ok()?;
            let waited = (today - earliest).num_days();
            (waited >= 0 && waited % EXPECTED_NUDGE_DAYS == 0).then(|| {
                let sum = format!("{} {}", money_text(item.amount, ru), item.asset.symbol);
                let late = item.overdue(&day);
                let body = match (ru, late) {
                    (true, false) => format!("Ждём {sum}. Пришло?"),
                    (true, true) => {
                        format!("Просрочено: {sum} ещё не пришло. Записать, сдвинуть или отменить?")
                    }
                    (false, false) => format!("Waiting for {sum}. Has it arrived?"),
                    (false, true) => {
                        format!("Overdue: {sum} has not arrived. Record, move or cancel?")
                    }
                };
                let body = if item.note.is_empty() {
                    body
                } else {
                    format!("{} · {body}", item.note)
                };
                notice_at(
                    NoticeCategory::Expected,
                    format!("expected:{}:{day}", item.id),
                    notice_title(NoticeCategory::Expected, ru),
                    body,
                    None,
                    format!("{day}T00:00:00Z"),
                    delivered_at.to_string(),
                )
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn logged(key: &str, link: Option<&str>) -> NoticeRecord {
        NoticeRecord {
            key: key.into(),
            category: NoticeCategory::Reminder,
            title: String::new(),
            body: String::new(),
            link: link.map(Into::into),
            at: "2026-11-01T07:00:00Z".into(),
            delivered_at: "2026-11-01T07:00:00Z".into(),
            read: false,
        }
    }

    #[test]
    fn old_links_in_the_log_lead_to_the_merged_pages() {
        let doc = VaultDoc {
            notification_log: vec![
                logged("a", Some("automations-reminders")),
                logged("b", Some("money-health")),
                logged("c", Some("stores")),
                logged("d", Some("wallet:s1")),
                logged("e", None),
            ],
            ..VaultDoc::default()
        };
        let links: Vec<_> = notifications(&doc)
            .into_iter()
            .map(|record| record.link)
            .collect();
        assert_eq!(
            links,
            [
                None,
                Some("wallet:s1".into()),
                Some(kopek_base::routes::CAPITAL.into()),
                Some(kopek_base::routes::MONEY.into()),
                Some(kopek_base::routes::NOTIFICATIONS_REMINDERS.into()),
            ]
        );
        assert_eq!(
            doc.notification_log[0].link.as_deref(),
            Some("automations-reminders")
        );
    }

    fn waiting(
        earliest: &str,
        latest: &str,
        state: kopek_model::ExpectedState,
    ) -> kopek_model::ExpectedItem {
        kopek_model::ExpectedItem {
            id: "exp".into(),
            kind: kopek_model::ExpectedKind::Refund,
            from: None,
            to_store_id: "card".into(),
            asset: kopek_model::AssetRef::fiat("RUB", "Russian Ruble"),
            amount: Amount::parse("2500").unwrap(),
            earliest: earliest.into(),
            latest: latest.into(),
            state,
            reserve: false,
            settled_tx_id: None,
            source: None,
            purchase_tx_id: None,
            note: "Возврат за куртку".into(),
            created_at: "2026-12-01T00:00:00Z".into(),
        }
    }

    #[test]
    fn expected_reminder_comes_on_day_one_then_every_three_days_while_open() {
        let item = waiting(
            "2026-12-02",
            "2026-12-05",
            kopek_model::ExpectedState::Planned,
        );
        let day = |raw: &str| chrono::NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap();
        let told = |raw: &str| expected_notices(std::slice::from_ref(&item), day(raw), true, "now");
        assert!(told("2026-12-01").is_empty(), "not before the window");
        let first = told("2026-12-02");
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].key, "expected:exp:2026-12-02");
        assert_eq!(first[0].category, NoticeCategory::Expected);
        assert!(first[0].body.starts_with("Возврат за куртку · Ждём"));
        assert!(told("2026-12-03").is_empty() && told("2026-12-04").is_empty());
        assert_eq!(told("2026-12-05").len(), 1);
        assert!(told("2026-12-08")[0].body.contains("Просрочено"));
        let arrived = waiting(
            "2026-12-02",
            "2026-12-05",
            kopek_model::ExpectedState::Arrived,
        );
        assert!(expected_notices(&[arrived], day("2026-12-05"), true, "now").is_empty());
    }
}
