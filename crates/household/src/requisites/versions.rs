//! The dated history of a company's requisites (spec «Typed contacts»,
//! «Requisites history»): a change is a new version from a date, the past is
//! never rewritten, and any date can be asked what was in effect.

use chrono::NaiveDate;
use kopek_base::error::{Error, Result};
use kopek_base::requisite::{RequisiteField, RequisiteProblem, RequisiteViolation};
use kopek_model::{CompanyProfile, CompanyRequisites, RequisitesVersion};
use serde::{Deserialize, Serialize};

/// The requisites in effect on one day.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RequisitesSnapshot {
    pub name: String,
    pub requisites: CompanyRequisites,
    /// `YYYY-MM-DD`; `None` = from the start.
    pub valid_from: Option<String>,
    /// The last day, `YYYY-MM-DD`; `None` = still in effect.
    pub valid_until: Option<String>,
    /// It is the newest version (what the editor shows).
    pub current: bool,
}

fn date_error() -> Error {
    Error::Requisite(RequisiteViolation::new(
        RequisiteField::RequisitesFrom,
        RequisiteProblem::Date,
    ))
}

/// A `YYYY-MM-DD` date, or `REQUISITE_DATE`.
pub fn parse_day(value: &str) -> Result<NaiveDate> {
    NaiveDate::parse_from_str(value.trim(), "%Y-%m-%d").map_err(|_| date_error())
}

/// The versioned part of a company: its name and its requisites.
#[derive(Debug, Clone, PartialEq)]
pub struct VersionedPart<'part> {
    pub name: &'part str,
    pub requisites: &'part CompanyRequisites,
}

/// Put a new `(name, requisites)` into `profile`: unchanged keeps it as is; a
/// first fill or a same-day correction replaces the current version; otherwise
/// the current one goes to the history and the new one starts on `from`.
/// `old_name` is the contact's name before the edit.
pub fn apply_version(
    profile: &mut CompanyProfile,
    old_name: &str,
    new: VersionedPart<'_>,
    from: &str,
    now: &str,
) -> Result<()> {
    let from_day = parse_day(from)?;
    let unchanged = old_name == new.name && profile.requisites == *new.requisites;
    if unchanged {
        return Ok(());
    }
    if profile.requisites.is_blank() {
        profile.requisites = new.requisites.clone();
        return Ok(());
    }
    if let Some(current) = &profile.requisites_from {
        let current_day = parse_day(current)?;
        if from_day < current_day {
            return Err(date_error());
        }
        if from_day == current_day {
            profile.requisites = new.requisites.clone();
            return Ok(());
        }
    }
    profile.history.push(RequisitesVersion {
        valid_from: profile.requisites_from.take(),
        name: old_name.to_string(),
        requisites: std::mem::replace(&mut profile.requisites, new.requisites.clone()),
        replaced_at: now.to_string(),
    });
    profile.requisites_from = Some(from_day.format("%Y-%m-%d").to_string());
    Ok(())
}

/// Every version, oldest first, the current one last.
fn versions(profile: &CompanyProfile, name: &str) -> Vec<RequisitesSnapshot> {
    let mut all: Vec<RequisitesSnapshot> = profile
        .history
        .iter()
        .map(|version| RequisitesSnapshot {
            name: version.name.clone(),
            requisites: version.requisites.clone(),
            valid_from: version.valid_from.clone(),
            ..RequisitesSnapshot::default()
        })
        .collect();
    all.push(RequisitesSnapshot {
        name: name.to_string(),
        requisites: profile.requisites.clone(),
        valid_from: profile.requisites_from.clone(),
        current: true,
        ..RequisitesSnapshot::default()
    });
    let starts: Vec<Option<String>> = all
        .iter()
        .skip(1)
        .map(|next| next.valid_from.clone())
        .collect();
    for (version, next_from) in all.iter_mut().zip(starts) {
        version.valid_until = next_from
            .and_then(|day| parse_day(&day).ok())
            .and_then(|day| day.pred_opt())
            .map(|day| day.format("%Y-%m-%d").to_string());
    }
    all
}

/// The version in effect on `date`; `None` when the date is before the first
/// version (one with a start date).
pub fn requisites_at(
    profile: &CompanyProfile,
    name: &str,
    date: &str,
) -> Result<Option<RequisitesSnapshot>> {
    let day = parse_day(date)?;
    let starts_by = |version: &RequisitesSnapshot| match &version.valid_from {
        None => true,
        Some(from) => parse_day(from).is_ok_and(|from| from <= day),
    };
    Ok(versions(profile, name).into_iter().rev().find(starts_by))
}

#[cfg(test)]
mod tests {
    use super::*;
    use pretty_assertions::assert_eq;

    fn requisites(address: &str) -> CompanyRequisites {
        CompanyRequisites {
            country: "RU".into(),
            legal_address: address.into(),
            ..CompanyRequisites::default()
        }
    }

    fn change(profile: &mut CompanyProfile, address: &str, from: &str) -> Result<()> {
        apply_version(
            profile,
            "ООО «Ромашка»",
            VersionedPart {
                name: "ООО «Ромашка»",
                requisites: &requisites(address),
            },
            from,
            "2026-11-27T10:00:00Z",
        )
    }

    #[test]
    fn a_first_fill_is_not_history() {
        let mut profile = CompanyProfile::default();
        change(&mut profile, "Покровка, 5", "2026-03-14").unwrap();
        assert!(profile.history.is_empty());
        assert_eq!(profile.requisites.legal_address, "Покровка, 5");
        assert_eq!(profile.requisites_from, None);
    }

    #[test]
    fn a_change_keeps_the_old_version_with_its_dates() {
        let mut profile = CompanyProfile::default();
        change(&mut profile, "Покровка, 5", "2026-03-14").unwrap();
        change(&mut profile, "Мясницкая, 12", "2026-11-03").unwrap();
        assert_eq!(profile.history.len(), 1);
        assert_eq!(profile.history[0].requisites.legal_address, "Покровка, 5");
        assert_eq!(profile.history[0].valid_from, None);
        assert_eq!(profile.requisites_from.as_deref(), Some("2026-11-03"));

        let before = requisites_at(&profile, "ООО «Ромашка»", "2026-11-02")
            .unwrap()
            .unwrap();
        assert_eq!(before.requisites.legal_address, "Покровка, 5");
        assert_eq!(before.valid_until.as_deref(), Some("2026-11-02"));
        assert!(!before.current);
        let after = requisites_at(&profile, "ООО «Ромашка»", "2026-11-03")
            .unwrap()
            .unwrap();
        assert_eq!(after.requisites.legal_address, "Мясницкая, 12");
        assert!(after.current);
        assert_eq!(after.valid_until, None);
    }

    #[test]
    fn the_same_day_corrects_and_an_earlier_day_is_refused() {
        let mut profile = CompanyProfile::default();
        change(&mut profile, "Покровка, 5", "2026-03-14").unwrap();
        change(&mut profile, "Мясницкая, 1", "2026-11-03").unwrap();
        change(&mut profile, "Мясницкая, 12", "2026-11-03").unwrap();
        assert_eq!(profile.history.len(), 1);
        assert_eq!(profile.requisites.legal_address, "Мясницкая, 12");
        let refused = change(&mut profile, "Лесная, 9", "2026-10-01").unwrap_err();
        assert_eq!(refused.code(), "REQUISITE_DATE");
    }

    #[test]
    fn an_unchanged_version_is_left_alone() {
        let mut profile = CompanyProfile::default();
        change(&mut profile, "Покровка, 5", "2026-03-14").unwrap();
        let kept = profile.clone();
        change(&mut profile, "Покровка, 5", "2026-11-03").unwrap();
        assert_eq!(profile, kept);
    }

    #[test]
    fn a_rename_is_a_new_version_that_remembers_the_old_name() {
        let mut profile = CompanyProfile::default();
        change(&mut profile, "Покровка, 5", "2026-03-14").unwrap();
        apply_version(
            &mut profile,
            "ООО «Ромашка»",
            VersionedPart {
                name: "ООО «Ромашка Плюс»",
                requisites: &requisites("Покровка, 5"),
            },
            "2026-11-03",
            "now",
        )
        .unwrap();
        assert_eq!(profile.history[0].name, "ООО «Ромашка»");
        let old = requisites_at(&profile, "ООО «Ромашка Плюс»", "2026-05-01")
            .unwrap()
            .unwrap();
        assert_eq!(old.name, "ООО «Ромашка»");
    }

    #[test]
    fn a_date_before_a_dated_first_version_has_no_requisites() {
        let profile = CompanyProfile {
            requisites: requisites("Лесная, 9"),
            requisites_from: Some("2026-11-20".into()),
            ..CompanyProfile::default()
        };
        assert_eq!(requisites_at(&profile, "ИП", "2026-11-06").unwrap(), None);
        assert!(requisites_at(&profile, "ИП", "06.11.2026").is_err());
    }
}
