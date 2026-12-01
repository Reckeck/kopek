//! The own fields of a person (a birthday) and of an exchanger (platform,
//! P2P) on create and edit (owner 27.11, Q28). Like the company profile, a
//! draft without the section keeps what is stored, and a kind switch keeps the
//! other kinds' sections.

use chrono::NaiveDate;
use kopek_base::error::{Error, Result};
use kopek_model::{Contact, ContactKind, ExchangerProfile, PersonProfile};

fn checked_birthday(value: Option<String>) -> Result<Option<String>> {
    let Some(day) = value
        .map(|day| day.trim().to_string())
        .filter(|day| !day.is_empty())
    else {
        return Ok(None);
    };
    NaiveDate::parse_from_str(&day, "%Y-%m-%d")
        .map_err(|_| Error::InvalidInput("birthday: not a YYYY-MM-DD date".into()))?;
    Ok(Some(day))
}

/// The person section a draft gives a contact. `stored` is the contact as it
/// is (an edit) or `None` (a new one).
pub fn plan_person(
    stored: Option<&Contact>,
    kind: ContactKind,
    draft: Option<PersonProfile>,
) -> Result<Option<PersonProfile>> {
    let kept = stored.and_then(|contact| contact.person.clone());
    let Some(draft) = draft.filter(|_| kind == ContactKind::Person) else {
        return Ok(kept);
    };
    Ok(Some(PersonProfile {
        birthday: checked_birthday(draft.birthday)?,
    }))
}

/// The exchanger section a draft gives a contact.
pub fn plan_exchanger(
    stored: Option<&Contact>,
    kind: ContactKind,
    draft: Option<ExchangerProfile>,
) -> Option<ExchangerProfile> {
    let kept = stored.and_then(|contact| contact.exchanger.clone());
    let Some(draft) = draft.filter(|_| kind == ContactKind::Exchanger) else {
        return kept;
    };
    Some(ExchangerProfile {
        platform: draft.platform.trim().to_string(),
        p2p: draft.p2p,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use pretty_assertions::assert_eq;

    fn born(day: &str) -> Option<PersonProfile> {
        Some(PersonProfile {
            birthday: Some(day.into()),
        })
    }

    #[test]
    fn a_person_keeps_a_trimmed_birthday() {
        let planned = plan_person(None, ContactKind::Person, born(" 1990-04-12 ")).unwrap();
        assert_eq!(planned, born("1990-04-12"));
    }

    #[test]
    fn an_empty_birthday_is_none() {
        let planned = plan_person(None, ContactKind::Person, born("  ")).unwrap();
        assert_eq!(planned, Some(PersonProfile::default()));
    }

    #[test]
    fn a_bad_birthday_is_refused_with_the_field() {
        let error = plan_person(None, ContactKind::Person, born("12.04.1990")).unwrap_err();
        assert!(error.to_string().contains("birthday"), "{error}");
    }

    #[test]
    fn a_draft_without_the_section_or_of_another_kind_keeps_the_stored_one() {
        let stored = Contact {
            person: born("1990-04-12"),
            exchanger: Some(ExchangerProfile {
                platform: "Bybit P2P".into(),
                p2p: true,
            }),
            ..Contact::default()
        };
        assert_eq!(
            plan_person(Some(&stored), ContactKind::Person, None).unwrap(),
            stored.person
        );
        assert_eq!(
            plan_person(Some(&stored), ContactKind::Company, born("2000-01-01")).unwrap(),
            stored.person
        );
        assert_eq!(
            plan_exchanger(Some(&stored), ContactKind::Person, None),
            stored.exchanger
        );
    }

    #[test]
    fn an_exchanger_gets_a_trimmed_platform() {
        let draft = ExchangerProfile {
            platform: "  Telegram ".into(),
            p2p: true,
        };
        assert_eq!(
            plan_exchanger(None, ContactKind::Exchanger, Some(draft)),
            Some(ExchangerProfile {
                platform: "Telegram".into(),
                p2p: true,
            })
        );
    }
}
