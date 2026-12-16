//! A draft the user marked becomes a rule.

use kopek_model::{
    BankField as Field, BankPiece as Piece, BankRule as Rule, BankRuleDraft as Draft,
    BankRulePreview, BankRuleProblem as Problem,
};

use crate::parse::{Capture, Outcome, parse};
use crate::rules::{Bank, BankRules, check_own, has_word};

/// The template of marked pieces: a mark and everything up to its next piece is one placeholder when nothing but
/// space stands between them. A brace of the text itself cannot stand in a template, so it counts as free text.
pub(crate) fn template(pieces: &[Piece]) -> String {
    let mut out = String::new();
    let mut space = String::new();
    let mut last = None;
    for piece in pieces {
        if piece.field.is_none() && piece.text.trim().is_empty() {
            space.push_str(&piece.text);
            continue;
        }
        let field = match piece.text.as_str() {
            "{" | "}" => piece.field.or(Some(Field::Any)),
            _ => piece.field,
        };
        if field.is_some() && field == last {
            space.clear();
            continue;
        }
        out.push_str(&std::mem::take(&mut space));
        match field {
            Some(field) => out.push_str(&format!("{{{}}}", field.name())),
            None => out.push_str(&piece.text),
        }
        last = field;
    }
    out.push_str(&space);
    out.trim().to_string()
}

/// The rule of a draft, with an empty `id`, or what keeps the draft from being one.
pub fn compose(draft: &Draft) -> Result<Rule, Problem> {
    let marked = |field| {
        draft
            .title
            .iter()
            .chain(&draft.text)
            .any(|piece| piece.field == Some(field))
    };
    let moves = draft.kind.moves().is_some();
    if moves && !marked(Field::Amount) {
        return Err(Problem::NoAmount);
    }
    let currency = draft
        .currency
        .clone()
        .filter(|_| moves && !marked(Field::Currency));
    if moves && !marked(Field::Currency) && currency.is_none() {
        return Err(Problem::NoCurrency);
    }
    let rule = Rule {
        id: String::new(),
        kind: draft.kind,
        title: Some(template(&draft.title)).filter(|title| !title.is_empty()),
        text: template(&draft.text),
        currency,
    };
    if !has_word(&rule) {
        return Err(Problem::NoWords);
    }
    check_own(&rule).map_err(|_| Problem::Unclear)?;
    Ok(rule)
}

/// What a draft does with the notification it was marked on. `fits` is left to the caller, who has the others.
pub fn preview(draft: &Draft, capture: &Capture) -> BankRulePreview {
    let problem = |problem| BankRulePreview {
        problem: Some(problem),
        ..BankRulePreview::default()
    };
    let rule = match compose(draft) {
        Ok(rule) => rule,
        Err(found) => return problem(found),
    };
    let Ok(rules) = alone(&rule) else {
        return problem(Problem::Unclear);
    };
    let operation = match parse(&rules, capture) {
        Outcome::Operation(operation) => Some(*operation),
        Outcome::Ignored if rule.kind.moves().is_none() => None,
        Outcome::Secret => return problem(Problem::Code),
        Outcome::Ignored | Outcome::Unparsed => return problem(Problem::Unread),
    };
    BankRulePreview {
        problem: None,
        rule: Some(rule),
        operation,
        fits: 0,
    }
}

/// A bank of one rule, to see what the rule does by itself.
pub fn alone(rule: &Rule) -> kopek_base::Result<BankRules> {
    let bank = Bank {
        id: "draft".into(),
        name: String::new(),
        version: 1,
        packages: vec!["draft".into()],
        rules: vec![rule.clone()],
    };
    BankRules::new(&bank)
}

#[cfg(test)]
#[path = "compose_tests.rs"]
mod tests;
