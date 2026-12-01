//! Contacts that may be one and the same (spec «Typed contacts», «Duplicates»;
//! board «Contacts — duplicate»): the same tax id, or the same name once quotes,
//! punctuation and the legal form are dropped.

use std::collections::BTreeMap;

use kopek_model::{Contact, ContactKind};
use serde::{Deserialize, Serialize};

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum DuplicateReason {
    #[default]
    SameTaxId,
    SimilarName,
}

/// Two contacts that look like one: `contact_id` is the older one.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ContactDuplicate {
    pub contact_id: String,
    pub other_id: String,
    pub reason: DuplicateReason,
}

/// Legal forms dropped from a name before comparing, lower case.
const LEGAL_FORMS: [&str; 22] = [
    "ооо", "оао", "зао", "пао", "ао", "ип", "нко", "тоо", "чуп", "уп", "gmbh", "ag", "kg", "llc",
    "ltd", "inc", "sa", "sas", "srl", "doo", "oü", "bv",
];

/// The name as compared: lower case, letters and digits only, the legal form
/// and «индивидуальный предприниматель» left out. «ООО «Ромашка»» → «ромашка».
pub fn name_key(name: &str) -> String {
    let lower = name
        .to_lowercase()
        .replace("индивидуальный предприниматель", " ");
    lower
        .split(|symbol: char| !symbol.is_alphanumeric())
        .filter(|word| !word.is_empty() && !LEGAL_FORMS.contains(word))
        .collect::<Vec<_>>()
        .join(" ")
}

fn tax_key(contact: &Contact) -> Option<String> {
    if contact.kind != ContactKind::Company {
        return None;
    }
    let tax: String = contact
        .company
        .as_ref()?
        .requisites
        .tax_id
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect::<String>()
        .to_uppercase();
    (!tax.is_empty()).then_some(tax)
}

fn dismissed(left: &Contact, right: &Contact) -> bool {
    left.not_duplicates.contains(&right.id) || right.not_duplicates.contains(&left.id)
}

/// Every pair of active contacts that share a tax id or a compared name, each
/// pair once (by tax id when both apply), without the pairs marked «Это разные».
pub fn find_duplicates(contacts: &[Contact]) -> Vec<ContactDuplicate> {
    let active: Vec<&Contact> = contacts
        .iter()
        .filter(|contact| !contact.archived)
        .collect();
    let mut pairs: BTreeMap<(usize, usize), DuplicateReason> = BTreeMap::new();
    let mut group_by = |key_of: &dyn Fn(&Contact) -> Option<String>, reason: DuplicateReason| {
        let mut groups: BTreeMap<String, Vec<usize>> = BTreeMap::new();
        for (index, contact) in active.iter().enumerate() {
            if let Some(key) = key_of(contact) {
                groups.entry(key).or_default().push(index);
            }
        }
        for members in groups.values() {
            for (position, first) in members.iter().enumerate() {
                for second in &members[position + 1..] {
                    pairs.entry((*first, *second)).or_insert(reason);
                }
            }
        }
    };
    group_by(&tax_key, DuplicateReason::SameTaxId);
    group_by(
        &|contact: &Contact| Some(name_key(&contact.name)).filter(|key| !key.is_empty()),
        DuplicateReason::SimilarName,
    );
    pairs
        .into_iter()
        .filter(|((first, second), _)| !dismissed(active[*first], active[*second]))
        .map(|((first, second), reason)| ContactDuplicate {
            contact_id: active[first].id.clone(),
            other_id: active[second].id.clone(),
            reason,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::{CompanyProfile, CompanyRequisites};
    use pretty_assertions::assert_eq;

    fn contact(id: &str, name: &str, tax: &str) -> Contact {
        Contact {
            id: id.into(),
            name: name.into(),
            kind: ContactKind::Company,
            company: Some(CompanyProfile {
                requisites: CompanyRequisites {
                    tax_id: tax.into(),
                    ..CompanyRequisites::default()
                },
                ..CompanyProfile::default()
            }),
            ..Contact::default()
        }
    }

    #[test]
    fn the_legal_form_and_quotes_do_not_count() {
        assert_eq!(name_key("ООО «Ромашка»"), "ромашка");
        assert_eq!(name_key("Ромашка"), "ромашка");
        assert_eq!(name_key("Müller Design GmbH"), "müller design");
        assert_eq!(name_key("ИП Лебедева М. С."), "лебедева м с");
        assert_eq!(
            name_key("Индивидуальный предприниматель Лебедева М. С."),
            "лебедева м с"
        );
    }

    #[test]
    fn a_name_found_on_the_fly_matches_the_client() {
        let found = find_duplicates(&[
            contact("client", "ООО «Ромашка»", "7701234560"),
            contact("fly", "Ромашка", ""),
            contact("other", "ООО «Вектор»", "7729876543"),
        ]);
        assert_eq!(
            found,
            vec![ContactDuplicate {
                contact_id: "client".into(),
                other_id: "fly".into(),
                reason: DuplicateReason::SimilarName,
            }]
        );
    }

    #[test]
    fn the_same_tax_id_wins_over_the_name_and_is_listed_once() {
        let found = find_duplicates(&[
            contact("one", "ООО «Ромашка»", "7701234560"),
            contact("two", "Romashka LLC", "7701 234560"),
            contact("three", "Ромашка", "7701234560"),
        ]);
        assert_eq!(found.len(), 3);
        assert!(
            found
                .iter()
                .all(|pair| pair.reason == DuplicateReason::SameTaxId)
        );
    }

    #[test]
    fn a_dismissed_or_archived_pair_is_left_out() {
        let mut client = contact("client", "ООО «Ромашка»", "");
        client.not_duplicates = vec!["fly".into()];
        let fly = contact("fly", "Ромашка", "");
        assert_eq!(find_duplicates(&[client, fly.clone()]), vec![]);
        let mut archived = contact("old", "Ромашка", "");
        archived.archived = true;
        assert_eq!(find_duplicates(&[archived, fly]), vec![]);
    }
}
