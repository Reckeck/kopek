//! Names instead of ids (spec `vault-cli-use`, F2): an account, a category, a
//! contact or a product is given by id or by name. Case and «ё»/«е» are ignored;
//! an exact match wins over a partial one; two matches are `AMBIGUOUS` with the
//! candidates; none is `NOT_FOUND` with the nearest names. A write takes only an
//! id or an exact name, never a partial match.

use serde_json::{Value, json};

use crate::error::CliError;

/// What a name can stand for: an id and every name it goes by.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Candidate {
    pub id: String,
    /// The label first, then other spellings (the Russian name of a built-in).
    pub names: Vec<String>,
}

impl Candidate {
    pub fn new(id: impl Into<String>, names: &[&str]) -> Self {
        Self {
            id: id.into(),
            names: names
                .iter()
                .filter(|name| !name.is_empty())
                .map(|name| (*name).to_owned())
                .collect(),
        }
    }

    fn shown(&self) -> &str {
        self.names.first().map_or(self.id.as_str(), String::as_str)
    }

    fn to_json(&self) -> Value {
        json!({ "id": self.id, "name": self.shown() })
    }
}

/// Lower case, «ё» as «е», spaces collapsed.
pub fn fold(text: &str) -> String {
    text.to_lowercase()
        .replace('ё', "е")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// How far `left` is from `right`, in single-letter edits.
fn distance(left: &str, right: &str) -> usize {
    let right: Vec<char> = right.chars().collect();
    let mut row: Vec<usize> = (0..=right.len()).collect();
    for (position, symbol) in left.chars().enumerate() {
        let mut diagonal = row[0];
        row[0] = position + 1;
        for (column, other) in right.iter().enumerate() {
            let above = row[column + 1];
            let cost = usize::from(symbol != *other);
            row[column + 1] = (row[column] + 1).min(above + 1).min(diagonal + cost);
            diagonal = above;
        }
    }
    row[right.len()]
}

fn nearest(wanted: &str, candidates: &[Candidate]) -> Vec<Value> {
    let mut scored: Vec<(usize, &Candidate)> = candidates
        .iter()
        .map(|candidate| {
            let best = candidate
                .names
                .iter()
                .map(|name| {
                    let name = fold(name);
                    if name.contains(wanted) || wanted.contains(&name) {
                        0
                    } else {
                        distance(wanted, &name)
                    }
                })
                .min()
                .unwrap_or(usize::MAX);
            (best, candidate)
        })
        .collect();
    scored.sort_by_key(|(score, candidate)| (*score, candidate.shown().to_owned()));
    scored
        .into_iter()
        .take(5)
        .map(|(_, candidate)| candidate.to_json())
        .collect()
}

/// How a name may match.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Strictness {
    /// Reads: an exact match, else a partial one.
    Partial,
    /// Writes: an id or an exact name only.
    Exact,
}

/// The one candidate `wanted` stands for.
pub fn resolve<'list>(
    what: &str,
    wanted: &str,
    candidates: &'list [Candidate],
    strictness: Strictness,
) -> Result<&'list Candidate, CliError> {
    let folded = fold(wanted);
    if let Some(found) = candidates.iter().find(|candidate| candidate.id == wanted) {
        let also_named: Vec<&Candidate> = candidates
            .iter()
            .filter(|other| {
                other.id != found.id && other.names.iter().any(|name| fold(name) == folded)
            })
            .collect();
        if also_named.is_empty() {
            return Ok(found);
        }
        let both: Vec<Value> = std::iter::once(found)
            .chain(also_named)
            .map(Candidate::to_json)
            .collect();
        return Err(CliError::new(
            "AMBIGUOUS",
            format!(
                "«{wanted}» is the id of one {what} and the exact name of another; give the id of one of `candidates` that you mean (a name that looks like an id is a trap)"
            ),
        )
        .with_details(json!({ "candidates": both })));
    }
    let exact: Vec<&Candidate> = candidates
        .iter()
        .filter(|candidate| candidate.names.iter().any(|name| fold(name) == folded))
        .collect();
    let chosen = match exact.len() {
        0 if strictness == Strictness::Partial && !folded.is_empty() => candidates
            .iter()
            .filter(|candidate| {
                candidate
                    .names
                    .iter()
                    .any(|name| fold(name).contains(&folded))
            })
            .collect(),
        _ => exact,
    };
    match chosen.as_slice() {
        [only] => Ok(only),
        [] => Err(CliError::new(
            "NOT_FOUND",
            format!(
                "no {what} is named «{wanted}»{}; the nearest are in `candidates`",
                if strictness == Strictness::Exact {
                    " (a write needs an exact name or an id)"
                } else {
                    ""
                }
            ),
        )
        .with_details(json!({ "candidates": nearest(&folded, candidates) }))),
        several => Err(CliError::new(
            "AMBIGUOUS",
            format!(
                "«{wanted}» fits {} {what}s; give the id of one of `candidates`",
                several.len()
            ),
        )
        .with_details(json!({
            "candidates": several.iter().map(|candidate| candidate.to_json()).collect::<Vec<_>>()
        }))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shops() -> Vec<Candidate> {
        vec![
            Candidate::new("a-1", &["Cash"]),
            Candidate::new("a-2", &["Cash Jar"]),
            Candidate::new("a-3", &["Ёлка Банк"]),
            Candidate::new("a-4", &["Elka Bank Travel"]),
            Candidate::new("a-5", &["Elka Bank Travel"]),
        ]
    }

    #[test]
    fn case_and_yo_are_ignored_and_an_exact_name_beats_a_partial_one() {
        let list = shops();
        assert_eq!(
            resolve("account", "cash", &list, Strictness::Partial)
                .unwrap()
                .id,
            "a-1"
        );
        assert_eq!(
            resolve("account", "елка банк", &list, Strictness::Partial)
                .unwrap()
                .id,
            "a-3"
        );
        assert_eq!(
            resolve("account", "a-2", &list, Strictness::Exact)
                .unwrap()
                .id,
            "a-2"
        );
        assert_eq!(
            resolve("account", "jar", &list, Strictness::Partial)
                .unwrap()
                .id,
            "a-2"
        );
    }

    #[test]
    fn two_matches_are_ambiguous_with_their_ids() {
        let list = shops();
        let error = resolve("account", "elka bank travel", &list, Strictness::Exact).unwrap_err();
        assert_eq!(error.code, "AMBIGUOUS");
        let details = error.details.unwrap();
        assert_eq!(details["candidates"].as_array().unwrap().len(), 2);
        let partial = resolve("account", "elka", &list, Strictness::Partial).unwrap_err();
        assert_eq!(partial.code, "AMBIGUOUS");
    }

    #[test]
    fn a_write_never_takes_a_partial_name() {
        let list = shops();
        let error = resolve("account", "jar", &list, Strictness::Exact).unwrap_err();
        assert_eq!(error.code, "NOT_FOUND");
        assert!(error.details.unwrap()["candidates"][0]["name"] == "Cash Jar");
        let missing = resolve("account", "zzz", &list, Strictness::Partial).unwrap_err();
        assert_eq!(missing.code, "NOT_FOUND");
        assert_eq!(
            resolve("account", "", &list, Strictness::Partial)
                .unwrap_err()
                .code,
            "NOT_FOUND"
        );
    }

    #[test]
    fn a_category_goes_by_its_russian_name_too() {
        let list = vec![Candidate::new("groceries", &["Groceries", "Продукты"])];
        assert_eq!(
            resolve("category", "продукты", &list, Strictness::Exact)
                .unwrap()
                .id,
            "groceries"
        );
    }

    #[test]
    fn an_id_that_is_also_another_ones_exact_name_is_ambiguous() {
        let list = [
            Candidate::new("s-1", &["Cash"]),
            Candidate::new("s-2", &["s-1"]),
        ];
        let error = resolve("account", "s-1", &list, Strictness::Exact).unwrap_err();
        assert_eq!(error.code, "AMBIGUOUS");
        assert_eq!(
            resolve("account", "s-2", &list, Strictness::Exact)
                .unwrap()
                .id,
            "s-2"
        );
    }
}
