//! What went wrong in a failed run, as a code the screen can word (owner, 04.12): a run stores only the
//! text of its error («Create an operation: store is archived: <id>»), so the journal row names the
//! account or the category the run could not use. The texts are those of `kopek_base::Error` and the
//! operation rules; the tests build them from the real errors, so a changed message fails here.

use kopek_base::Error;

/// Which record a failed run could not use.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum RunProblemCode {
    StoreArchived,
    StoreMissing,
    CategoryArchived,
    CategoryMissing,
}

/// A failed run's problem: the code and the id (the category key) of the record.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RunProblem {
    pub code: RunProblemCode,
    pub id: String,
}

/// The problem a run's error text says, `None` for any other error.
pub fn run_problem(note: &str) -> Option<RunProblem> {
    let problem = |code, id: &str| {
        Some(RunProblem {
            code,
            id: id.to_string(),
        })
    };
    let archived_store = Error::Archived(String::new()).to_string();
    let missing_store = Error::Missing("store ".into()).to_string();
    let invalid = Error::InvalidInput(String::new()).to_string();
    if let Some(id) = after(note, &archived_store) {
        return problem(RunProblemCode::StoreArchived, id);
    }
    if let Some(id) = after(note, &missing_store) {
        return problem(RunProblemCode::StoreMissing, id);
    }
    if let Some(key) = after(note, &format!("{invalid}unknown category ")) {
        return problem(RunProblemCode::CategoryMissing, key);
    }
    let rest = after(note, &format!("{invalid}category "))?;
    let key = rest.strip_suffix(" is archived")?;
    problem(RunProblemCode::CategoryArchived, key)
}

/// What follows `marker` in `note`, up to the end of the first line, `None` when it is empty.
fn after<'note>(note: &'note str, marker: &str) -> Option<&'note str> {
    let (_, rest) = note.split_once(marker)?;
    let id = rest.lines().next()?.split(';').next()?.trim();
    (!id.is_empty()).then_some(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(error: Error) -> Option<RunProblem> {
        run_problem(&format!("Create an operation: {error}"))
    }

    fn problem(code: RunProblemCode, id: &str) -> Option<RunProblem> {
        Some(RunProblem {
            code,
            id: id.into(),
        })
    }

    #[test]
    fn an_archived_store_names_its_id() {
        assert_eq!(
            said(Error::Archived("e5ad".into())),
            problem(RunProblemCode::StoreArchived, "e5ad")
        );
    }

    #[test]
    fn a_missing_store_names_its_id() {
        assert_eq!(
            said(Error::Missing("store e5ad".into())),
            problem(RunProblemCode::StoreMissing, "e5ad")
        );
    }

    #[test]
    fn a_category_that_is_archived_or_gone_names_its_key() {
        assert_eq!(
            said(Error::InvalidInput("category food is archived".into())),
            problem(RunProblemCode::CategoryArchived, "food")
        );
        assert_eq!(
            said(Error::InvalidInput("unknown category food".into())),
            problem(RunProblemCode::CategoryMissing, "food")
        );
    }

    #[test]
    fn any_other_error_has_no_problem() {
        assert_eq!(said(Error::InvalidInput("amount is zero".into())), None);
        assert_eq!(run_problem("more than 1000 steps in one run"), None);
    }
}
