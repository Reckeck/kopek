//! The user's own apps and rules for notifications (spec push-rules): any app can be read, and a rule is made by
//! marking a notification the app sent.

use kopek_bankpush::{Bank, BankRules, Capture, Outcome, alone, builtin, check_own, parse};
use kopek_model::{
    BankItemState, BankRule, BankRuleDraft, BankRulePreview, BankSource, MAX_BANK_RULES, VaultDoc,
};

use crate::error::{Error, Result};
use crate::service::Session;
use crate::usecases::bank_push::{capture_of, reread};

/// Longest name of an app kept, in characters.
const MAX_NAME: usize = 100;

/// Every app that can be read: the built-in banks, then those the user added, each with the user's rules first.
pub fn rules_of(doc: &VaultDoc) -> Vec<BankRules> {
    let own = |id: &str| doc.bank_sources.iter().find(|source| source.id == id);
    let known = builtin().iter().cloned();
    let added = doc
        .bank_sources
        .iter()
        .filter(|source| !is_builtin(&source.id))
        .map(|source| Bank {
            id: source.id.clone(),
            name: source.name.clone(),
            version: 1,
            packages: vec![source.id.clone()],
            rules: Vec::new(),
        });
    known
        .chain(added)
        .filter_map(|bank| {
            let rules = BankRules::new(&bank).ok()?;
            Some(match own(&bank.id) {
                Some(source) => rules.with_own(&source.rules),
                None => rules,
            })
        })
        .collect()
}

pub fn is_builtin(id: &str) -> bool {
    builtin().iter().any(|bank| bank.id == id)
}

/// The user's rules of an app, as they are tried.
pub fn own_rules(doc: &VaultDoc, id: &str) -> Vec<BankRule> {
    doc.bank_sources
        .iter()
        .find(|source| source.id == id)
        .map(|source| source.rules.clone())
        .unwrap_or_default()
}

/// The Android packages of the apps with these ids.
pub fn packages_of(doc: &VaultDoc, ids: &[String]) -> Vec<String> {
    rules_of(doc)
        .iter()
        .filter(|app| ids.iter().any(|id| id == app.bank()))
        .flat_map(|app| app.packages().iter().cloned())
        .collect()
}

/// Adds an app by its Android package and switches it on. An app of a built-in bank is that bank. Gives its id.
pub fn add_app(vault: &mut Session, package: &str, name: &str) -> Result<String> {
    let named = |symbol: char| symbol.is_ascii_alphanumeric() || matches!(symbol, '.' | '_');
    if package.is_empty() || package.len() > 255 || !package.chars().all(named) {
        return Err(Error::InvalidInput("not an Android package".into()));
    }
    let known = rules_of(&vault.doc)
        .iter()
        .find(|app| app.owns(package))
        .map(|app| app.bank().to_string());
    let name: String = name.trim().chars().take(MAX_NAME).collect();
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        let id = known.unwrap_or_else(|| {
            doc.bank_sources.push(BankSource {
                id: package.into(),
                name: if name.is_empty() {
                    package.into()
                } else {
                    name
                },
                rules: Vec::new(),
            });
            package.to_string()
        });
        if !doc.bank_push.banks.contains(&id) {
            doc.bank_push.banks.push(id.clone());
        }
        Ok(id)
    })
}

/// Forgets an app the user added: its rules, cards and waiting notifications. Booked operations stay.
pub fn remove_app(vault: &mut Session, id: &str) -> Result<()> {
    if is_builtin(id) {
        return Err(Error::InvalidInput("a built-in bank stays".into()));
    }
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        doc.bank_sources.retain(|source| source.id != id);
        doc.bank_push.banks.retain(|on| on != id);
        doc.bank_cards.retain(|card| card.bank != id);
        doc.bank_inbox
            .retain(|item| item.bank != id || item.state != BankItemState::Pending);
        Ok(())
    })
}

fn app_of(doc: &VaultDoc, id: &str) -> Result<BankRules> {
    rules_of(doc)
        .into_iter()
        .find(|app| app.bank() == id)
        .ok_or_else(|| Error::Missing(format!("app {id}")))
}

/// A first guess at a rule for a notification of an app.
pub fn suggest(doc: &VaultDoc, id: &str, capture: &Capture) -> Result<BankRuleDraft> {
    Ok(kopek_bankpush::suggest(capture, app_of(doc, id)?.name()))
}

/// What a draft reads in its notification and how many waiting ones of the app it fits. Nothing is saved.
pub fn preview(
    doc: &VaultDoc,
    id: &str,
    draft: &BankRuleDraft,
    capture: &Capture,
) -> Result<BankRulePreview> {
    let mut shown = kopek_bankpush::preview(draft, capture);
    if let Some(rule) = &shown.rule {
        let rules = alone(rule)?;
        let fits = doc
            .bank_inbox
            .iter()
            .filter(|item| item.bank == id && item.state == BankItemState::Pending)
            .filter_map(|item| item.text.as_ref())
            .filter(|text| {
                matches!(
                    parse(&rules, &capture_of(text)),
                    Outcome::Operation(_) | Outcome::Ignored
                )
            })
            .count();
        shown.fits = u32::try_from(fits).unwrap_or(u32::MAX);
    }
    Ok(shown)
}

/// Saves a rule of the user and reads the waiting notifications of the app again. The newest rule is tried first. A
/// rule with an empty `id` is new; one with an `id` comes back after a delete, or replaces itself.
pub fn save_rule(vault: &mut Session, id: &str, mut rule: BankRule) -> Result<()> {
    check_own(&rule)?;
    let name = app_of(&vault.doc, id)?.name().to_string();
    if rule.id.is_empty() {
        rule.id = uuid::Uuid::new_v4().to_string();
    }
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        let index = match doc.bank_sources.iter().position(|source| source.id == id) {
            Some(index) => index,
            None => {
                doc.bank_sources.push(BankSource {
                    id: id.into(),
                    name,
                    rules: Vec::new(),
                });
                doc.bank_sources.len() - 1
            }
        };
        let rules = &mut doc.bank_sources[index].rules;
        rules.retain(|other| other.id != rule.id);
        if rules.len() >= MAX_BANK_RULES {
            return Err(Error::InvalidInput("too many rules of one app".into()));
        }
        rules.insert(0, rule);
        let apps = rules_of(doc);
        reread(doc, &apps, Some(id));
        Ok(())
    })
}

/// Deletes a rule of the user; what it read and nobody reviewed becomes a text again.
pub fn delete_rule(vault: &mut Session, id: &str, rule_id: &str) -> Result<()> {
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        let found = doc
            .bank_sources
            .iter_mut()
            .find(|source| source.id == id)
            .and_then(|source| {
                let index = source.rules.iter().position(|rule| rule.id == rule_id)?;
                Some(source.rules.remove(index))
            });
        if found.is_none() {
            return Err(Error::Missing("rule".into()));
        }
        let apps = rules_of(doc);
        reread(doc, &apps, Some(id));
        Ok(())
    })
}

#[cfg(test)]
#[path = "bank_rules_tests.rs"]
mod tests;
