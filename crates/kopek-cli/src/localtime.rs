//! Days and months in the zone the app cuts them in (its settings, by default the OS
//! zone). The app tells the zone in its welcome frame; the rules of every IANA zone are
//! compiled in (`chrono-tz`, as in the app), so both sides agree on each day.

use chrono::{DateTime, Local, NaiveDate, NaiveTime, SecondsFormat, TimeZone, Utc};
use chrono_tz::Tz;

/// The zone days are cut in: the app's own (told in its welcome frame) or, for an app that
/// does not tell, the zone of this computer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Zone {
    /// The app's zone; `None` is the computer's.
    app: Option<Tz>,
    /// What the answer prints as the zone's name.
    name: String,
    /// Why the zone is the computer's, when it is.
    note: Option<String>,
}

impl Zone {
    /// The computer's zone: `TZ`, else `/etc/localtime`.
    pub fn os() -> Self {
        Self {
            app: None,
            name: os_zone_name(),
            note: None,
        }
    }

    /// The zone the app named; the computer's zone, with a note, when there is none or it is unknown.
    pub fn from_app(name: Option<&str>) -> Self {
        let Some(name) = name else {
            return Self {
                note: Some("the app did not tell its zone (an older app): days are cut in this computer's zone, which may differ from the app's".into()),
                ..Self::os()
            };
        };
        match name.parse::<Tz>() {
            Ok(zone) => Self {
                app: Some(zone),
                name: name.to_owned(),
                note: None,
            },
            Err(_) => Self {
                note: Some(format!(
                    "the app's zone `{name}` is unknown here: days are cut in this computer's zone, which may differ from the app's"
                )),
                ..Self::os()
            },
        }
    }

    pub fn name(&self) -> &str {
        &self.name
    }

    /// How an answer names its zone.
    pub fn to_json(&self) -> serde_json::Value {
        let source = if self.app.is_some() { "app" } else { "os" };
        match &self.note {
            None => serde_json::json!({ "name": self.name, "source": source }),
            Some(note) => {
                serde_json::json!({ "name": self.name, "source": source, "note": note })
            }
        }
    }

    /// `YYYY-MM-DD` of `moment` in this zone.
    pub fn day_of(&self, moment: DateTime<Utc>) -> String {
        match self.app {
            Some(zone) => moment.with_timezone(&zone).date_naive(),
            None => moment.with_timezone(&Local).date_naive(),
        }
        .to_string()
    }

    /// The day of an RFC 3339 timestamp here; the timestamp's own date when it cannot be read.
    pub fn day(&self, timestamp: &str) -> String {
        DateTime::parse_from_rfc3339(timestamp).map_or_else(
            |_| timestamp.chars().take(10).collect(),
            |moment| self.day_of(moment.to_utc()),
        )
    }

    /// `YYYY-MM-DD` today here.
    pub fn today(&self) -> String {
        self.day_of(Utc::now())
    }

    /// 12:00 of the day `YYYY-MM-DD` here, as an RFC 3339 UTC timestamp.
    pub fn noon_utc(&self, day: &str) -> Option<String> {
        let noon = parse_day(day)?.and_time(NaiveTime::from_hms_opt(12, 0, 0)?);
        let moment = match self.app {
            Some(zone) => zone.from_local_datetime(&noon).earliest()?.to_utc(),
            None => Local.from_local_datetime(&noon).earliest()?.to_utc(),
        };
        Some(moment.to_rfc3339_opts(SecondsFormat::Secs, true))
    }
}

/// A `YYYY-MM-DD` day, written exactly so.
fn parse_day(text: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(text, "%Y-%m-%d")
        .ok()
        .filter(|day| day.to_string() == text)
}

/// Whether `text` is a real `YYYY-MM-DD` day.
pub fn is_day(text: &str) -> bool {
    parse_day(text).is_some()
}

/// The computer's zone name: `TZ`, else the target of `/etc/localtime`, else `local`.
fn os_zone_name() -> String {
    if let Ok(zone) = std::env::var("TZ") {
        let zone = zone.trim_start_matches(':').to_owned();
        if !zone.is_empty() {
            return zone;
        }
    }
    std::fs::read_link("/etc/localtime")
        .ok()
        .and_then(|target| {
            let text = target.to_string_lossy().into_owned();
            text.split_once("zoneinfo/")
                .map(|(_, name)| name.to_owned())
        })
        .unwrap_or_else(|| "local".into())
}

/// `(year, month)` of `YYYY-MM`.
pub fn parse_month(text: &str) -> Option<(i32, u32)> {
    let (year, month) = text.split_once('-')?;
    if year.len() != 4 || month.len() != 2 {
        return None;
    }
    let (year, month): (i32, u32) = (year.parse().ok()?, month.parse().ok()?);
    (1..=12).contains(&month).then_some((year, month))
}

pub fn month_key(year: i32, month: u32) -> String {
    format!("{year:04}-{month:02}")
}

pub fn previous_month(year: i32, month: u32) -> (i32, u32) {
    if month == 1 {
        (year - 1, 12)
    } else {
        (year, month - 1)
    }
}

pub fn days_in_month(year: i32, month: u32) -> u32 {
    let leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    match month {
        2 if leap => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_local_day_is_within_a_day_of_the_utc_one() {
        let day = Zone::os().day("2026-12-15T12:00:00Z");
        assert!(
            ["2026-12-14", "2026-12-15", "2026-12-16"].contains(&day.as_str()),
            "{day}"
        );
        assert_eq!(Zone::os().day("garbage-in"), "garbage-in");
    }

    #[test]
    fn noon_of_a_day_is_that_day_again_in_every_zone() {
        for name in [
            "UTC",
            "Asia/Bangkok",
            "America/Los_Angeles",
            "Pacific/Auckland",
        ] {
            let zone = Zone::from_app(Some(name));
            assert_eq!(zone.to_json()["source"], "app", "{name}");
            for day in ["2026-12-15", "2026-03-29", "2027-01-01", "2028-02-29"] {
                let stamp = zone.noon_utc(day).unwrap();
                assert_eq!(zone.day(&stamp), day, "{name} {stamp}");
            }
        }
    }

    #[test]
    fn the_apps_zone_cuts_the_day_not_the_shells() {
        let bangkok = Zone::from_app(Some("Asia/Bangkok"));
        let utc = Zone::from_app(Some("UTC"));
        for (instant, in_bangkok, in_utc) in [
            ("2026-12-15T17:30:00Z", "2026-12-16", "2026-12-15"),
            ("2026-12-31T20:00:00Z", "2027-01-01", "2026-12-31"),
            ("2026-12-31T16:59:59Z", "2026-12-31", "2026-12-31"),
        ] {
            assert_eq!(bangkok.day(instant), in_bangkok, "{instant}");
            assert_eq!(utc.day(instant), in_utc, "{instant}");
        }
        assert_eq!(bangkok.day("2026-12-16T00:30:00.250+07:00"), "2026-12-16");
        assert_eq!(utc.day("2026-12-16T00:30:00.250+07:00"), "2026-12-15");
        assert_eq!(
            bangkok.noon_utc("2027-01-01").as_deref(),
            Some("2027-01-01T05:00:00Z")
        );
    }

    #[test]
    fn an_unknown_or_missing_zone_falls_back_and_says_so() {
        let none = Zone::from_app(None);
        assert!(
            none.to_json()["note"]
                .as_str()
                .unwrap()
                .contains("older app")
        );
        let odd = Zone::from_app(Some("Nowhere/Land"));
        assert_eq!(odd.to_json()["source"], "os");
        assert!(
            odd.to_json()["note"]
                .as_str()
                .unwrap()
                .contains("unknown here")
        );
        assert_eq!(
            Zone::from_app(Some("../etc/passwd")).to_json()["source"],
            "os"
        );
        assert!(
            is_day("2028-02-29")
                && !is_day("2026-02-29")
                && !is_day("2026-1-1")
                && !is_day("2026-12-1x")
        );
    }

    #[test]
    fn months_parse_and_step() {
        assert_eq!(parse_month("2026-12"), Some((2026, 12)));
        for bad in [
            "2026-13", "2026-00", "26-12", "2026/12", "2026-1", "december", "",
        ] {
            assert_eq!(parse_month(bad), None, "{bad}");
        }
        assert_eq!(previous_month(2026, 1), (2025, 12));
        assert_eq!(days_in_month(2028, 2), 29);
        assert_eq!(days_in_month(2026, 2), 28);
        assert_eq!(month_key(2026, 3), "2026-03");
    }
}
