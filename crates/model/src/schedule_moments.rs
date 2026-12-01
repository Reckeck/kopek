//! The planned moments of a schedule: the parameters an "on schedule" trigger
//! reads, the dates they plan in a window, moved off days off.

use chrono::{Datelike, Duration, NaiveDate};
use serde_json::{Map, Value};

use kopek_base::calendar::workdays::{WorkdayRules, WorkdayShift};
use kopek_base::calendar::{Calendar, clamp_day};

use crate::json_value::{json_field, json_number, json_text};

/// How far back a schedule looks for missed moments.
const LOOKBACK_DAYS: i64 = 400;
/// How far a moved date may be from its planned one: the New Year holidays
/// and the weekends around them stay well inside.
const SHIFT_MARGIN_DAYS: i64 = 20;

fn hour_minute(raw: &str) -> (u32, u32) {
    let mut parts = raw.trim().splitn(2, ':');
    let hour = parts.next().and_then(|part| part.parse().ok()).unwrap_or(9);
    let minute = parts.next().and_then(|part| part.parse().ok()).unwrap_or(0);
    (hour.min(23), minute.min(59))
}

fn whole(value: Option<&Value>, default: i64) -> i64 {
    value
        .and_then(json_number)
        .and_then(|amount| amount.into_inner().trunc().to_string().parse().ok())
        .unwrap_or(default)
}

/// The local date an anchor falls on: an RFC3339 moment is cut in the
/// calendar's zone; a bare `YYYY-MM-DD` (what older graphs stored) is taken as is.
fn anchor_date(raw: &str, cal: &Calendar) -> Option<NaiveDate> {
    cal.date_of_iso(raw)
        .or_else(|| NaiveDate::parse_from_str(raw.get(..10).unwrap_or(raw), "%Y-%m-%d").ok())
}

/// Every moment a schedule plans in `(after, until]`, oldest first, at most
/// `limit` of the newest, and how many older ones were left out.
///
/// With `workday` set to `back` or `forward` a planned date that falls on a
/// weekend or a public holiday moves to a working day. The dates are looked
/// for a little beyond `(after, until]` on both sides, so a date of next week
/// moved back to today is not missed, and only the moved moments inside the
/// window are kept.
pub fn schedule_moments_limited(
    params: &Map<String, Value>,
    cal: &Calendar,
    after: i64,
    until: i64,
    limit: usize,
) -> (Vec<i64>, usize) {
    let every = json_field(params, "every").map_or_else(|| "month".to_string(), json_text);
    let interval = whole(json_field(params, "interval"), 1).max(1);
    // Which month of each `interval` a monthly schedule takes: 0 — the one whose index divides by it.
    let phase = whole(json_field(params, "phase"), 0).rem_euclid(interval);
    let day = whole(json_field(params, "day"), 1).clamp(1, 31) as u8;
    let weekday = whole(json_field(params, "weekday"), 4).clamp(0, 6);
    let (hour, minute) =
        hour_minute(&json_field(params, "time").map_or_else(|| "09:00".to_string(), json_text));

    let shift = WorkdayShift::from_param(
        &json_field(params, "workday").map_or_else(String::new, json_text),
    );
    let rules = WorkdayRules::ru_default();
    let margin = if shift == WorkdayShift::None {
        0
    } else {
        SHIFT_MARGIN_DAYS
    };
    let last = cal.date_of(until) + Duration::days(margin);
    let first = (cal.date_of(after) - Duration::days(margin))
        .max(cal.date_of(until) - Duration::days(LOOKBACK_DAYS));
    // «Every N days» counts from `anchor` when set (an automation's first
    // date), else from a fixed Monday.
    let epoch = json_field(params, "anchor")
        .map(json_text)
        .and_then(|raw| anchor_date(&raw, cal))
        .unwrap_or_else(|| NaiveDate::from_ymd_opt(1970, 1, 5).unwrap_or_default());
    let planned = |date: NaiveDate| -> bool {
        match every.as_str() {
            "day" => (date - epoch).num_days().rem_euclid(interval) == 0,
            "week" => {
                i64::from(date.weekday().num_days_from_monday()) == weekday
                    && ((date - epoch).num_days().div_euclid(7)).rem_euclid(interval) == 0
            }
            _ => {
                let month_index = i64::from(date.year()) * 12 + i64::from(date.month0());
                date == clamp_day(date, day) && month_index.rem_euclid(interval) == phase
            }
        }
    };
    let mut out = Vec::new();
    let mut date = first;
    while date <= last {
        if planned(date) {
            let moment = cal.at_local_hm(shift.apply(date, &rules), hour, minute);
            if moment > after && moment <= until {
                out.push(moment);
            }
        }
        date += Duration::days(1);
    }
    // Two planned dates moved onto one working day fire once.
    out.sort_unstable();
    out.dedup();
    let skipped = out.len().saturating_sub(limit);
    out.drain(..skipped);
    (out, skipped)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn dates(params: &Value, after: &str, until: &str) -> Vec<String> {
        dates_in("UTC", params, after, until)
    }

    fn dates_in(zone: &str, params: &Value, after: &str, until: &str) -> Vec<String> {
        let cal = Calendar::new(zone);
        let secs = |iso: &str| kopek_base::time::unix_secs(iso).unwrap_or_default();
        let plan = params.as_object().cloned().unwrap_or_default();
        let (moments, _) = schedule_moments_limited(&plan, &cal, secs(after), secs(until), 50);
        moments
            .iter()
            .map(|moment| cal.date_of(*moment).to_string())
            .collect()
    }

    #[test]
    fn every_three_months_plans_the_first_month_of_each_quarter() {
        let plan = json!({ "every": "month", "interval": "3", "day": 10 });
        assert_eq!(
            dates(&plan, "2026-01-01T00:00:00Z", "2026-12-31T23:00:00Z"),
            vec!["2026-01-10", "2026-04-10", "2026-07-10", "2026-10-10"]
        );
    }

    #[test]
    fn a_phase_moves_the_quarter_to_its_second_or_third_month() {
        let second = json!({ "every": "month", "interval": "3", "phase": 1, "day": 31 });
        assert_eq!(
            dates(&second, "2026-01-01T00:00:00Z", "2026-12-31T23:00:00Z"),
            vec!["2026-02-28", "2026-05-31", "2026-08-31", "2026-11-30"]
        );
        let third = json!({ "every": "month", "interval": "3", "phase": 2, "day": 5 });
        assert_eq!(
            dates(&third, "2026-01-01T00:00:00Z", "2026-12-31T23:00:00Z"),
            vec!["2026-03-05", "2026-06-05", "2026-09-05", "2026-12-05"]
        );
    }

    #[test]
    fn a_quarterly_date_on_a_day_off_moves_to_the_working_day_before() {
        // 2026-01-10 is a Saturday; Friday the 9th is the first working day after the New Year holidays.
        let plan = json!({ "every": "month", "interval": "3", "day": 10, "workday": "back" });
        assert_eq!(
            dates(&plan, "2026-01-01T00:00:00Z", "2026-04-30T23:00:00Z"),
            vec!["2026-01-09", "2026-04-10"]
        );
    }

    #[test]
    fn every_n_days_counts_from_the_local_date_of_the_first_moment() {
        // 02.03 in Moscow and 02.03 in Novosibirsk are still 01.03 in UTC; in New York 02.03 22:00 is already 03.03 in UTC.
        for (zone, starts_at, expected) in [
            (
                "Europe/Moscow",
                "2026-03-01T21:00:00Z",
                vec!["2026-03-02", "2026-03-05", "2026-03-08"],
            ),
            (
                "Asia/Novosibirsk",
                "2026-03-01T18:00:00Z",
                vec!["2026-03-02", "2026-03-05", "2026-03-08"],
            ),
            (
                "America/New_York",
                "2026-03-03T03:00:00Z",
                vec!["2026-03-02", "2026-03-05", "2026-03-08"],
            ),
        ] {
            let plan =
                json!({ "every": "day", "interval": "3", "anchor": starts_at, "time": "09:00" });
            assert_eq!(
                dates_in(zone, &plan, "2026-03-01T00:00:00Z", "2026-03-08T23:00:00Z"),
                expected,
                "{zone}"
            );
        }
    }

    #[test]
    fn a_bare_date_anchor_of_an_older_graph_still_counts() {
        let plan = json!({ "every": "day", "interval": "2", "anchor": "2026-03-02" });
        assert_eq!(
            dates(&plan, "2026-03-01T00:00:00Z", "2026-03-07T00:00:00Z"),
            vec!["2026-03-02", "2026-03-04", "2026-03-06"]
        );
    }
}
