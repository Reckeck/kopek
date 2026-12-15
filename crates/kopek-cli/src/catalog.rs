//! The names an agent speaks in, from the app's lists: accounts, categories,
//! products. One read each, shared by the commands that need names.

use serde_json::{Value, json};

use crate::builtin;
use crate::calls::Calls;
use crate::error::CliError;
use crate::names::Candidate;

fn rows(answer: Value, command: &str) -> Result<Vec<Value>, CliError> {
    match answer {
        Value::Array(rows) => Ok(rows),
        _ => Err(CliError::new(
            "BAD_ANSWER",
            format!("`{command}` did not answer a list"),
        )),
    }
}

/// An account of the app, as the agent sees it.
#[derive(Debug, Clone)]
pub struct Account {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub parent: Option<String>,
    /// The one currency the account is bound to; `None` when it takes any.
    pub currency: Option<String>,
    pub archived: bool,
    pub purpose: String,
    pub crypto: bool,
    /// Holds money in fiat: a cash or bank account whose binding is any currency or one fiat currency.
    pub fiat: bool,
}

impl Account {
    fn from_row(row: &Value) -> Self {
        Self {
            id: row["id"].as_str().unwrap_or_default().to_owned(),
            name: row["name"].as_str().unwrap_or_default().to_owned(),
            kind: row["kind"].as_str().unwrap_or_default().to_owned(),
            parent: row["parent_id"].as_str().map(str::to_owned),
            currency: row["binding"]["asset"]["symbol"]
                .as_str()
                .map(str::to_uppercase),
            archived: row["archived"].as_bool().unwrap_or(false),
            purpose: row["purpose"].as_str().unwrap_or_default().to_owned(),
            crypto: !row["crypto_account_id"].is_null(),
            fiat: matches!(row["kind"].as_str(), Some("cash" | "bank"))
                && (row["binding"].as_str() == Some("any")
                    || row["binding"]["asset"]["chain"].as_str() == Some("fiat")),
        }
    }

    pub fn to_json(&self, names: &[Account]) -> Value {
        let mut value = json!({ "id": self.id, "name": self.name, "kind": self.kind });
        if let Some(parent) = self
            .parent
            .as_deref()
            .and_then(|id| names.iter().find(|other| other.id == id))
        {
            value["parent"] = json!({ "id": parent.id, "name": parent.name });
        }
        if let Some(currency) = &self.currency {
            value["currency"] = json!(currency);
        }
        if self.archived {
            value["archived"] = json!(true);
        }
        value["purpose"] = json!(self.purpose);
        value
    }

    pub fn candidate(&self) -> Candidate {
        Candidate::new(self.id.clone(), &[&self.name])
    }
}

pub fn accounts(calls: &mut impl Calls) -> Result<Vec<Account>, CliError> {
    let answer = calls.call("list_stores", &json!({}))?;
    Ok(rows(answer, "list_stores")?
        .iter()
        .map(Account::from_row)
        .collect())
}

/// The accounts of an answer already read.
pub fn parse_accounts(answer: &Value) -> Vec<Account> {
    answer
        .as_array()
        .into_iter()
        .flatten()
        .map(Account::from_row)
        .collect()
}

/// The categories of an answer already read.
pub fn parse_categories(answer: &Value) -> Vec<Category> {
    answer
        .as_array()
        .into_iter()
        .flatten()
        .map(Category::from_row)
        .collect()
}

/// A category: the owner's label, else the built-in names of its key.
#[derive(Debug, Clone)]
pub struct Category {
    pub key: String,
    pub name: String,
    pub name_ru: Option<String>,
    pub group: String,
    pub parent: Option<String>,
    pub archived: bool,
}

impl Category {
    fn from_row(row: &Value) -> Self {
        let key = row["key"].as_str().unwrap_or_default().to_owned();
        let builtin = builtin::names_of(&key);
        let label = row["name"].as_str().filter(|label| !label.is_empty());
        Self {
            name: label
                .map(str::to_owned)
                .or_else(|| builtin.map(|(english, _)| english.to_owned()))
                .unwrap_or_else(|| key.clone()),
            name_ru: label
                .is_none()
                .then(|| builtin.map(|(_, russian)| russian.to_owned()))
                .flatten(),
            group: row["group"].as_str().unwrap_or_default().to_owned(),
            parent: row["parent"].as_str().map(str::to_owned),
            archived: row["archived"].as_bool().unwrap_or(false),
            key,
        }
    }

    pub fn to_json(&self) -> Value {
        let mut value = json!({ "key": self.key, "name": self.name, "group": self.group });
        if let Some(russian) = &self.name_ru {
            value["name_ru"] = json!(russian);
        }
        if let Some(parent) = &self.parent {
            value["parent"] = json!(parent);
        }
        if self.archived {
            value["archived"] = json!(true);
        }
        value
    }

    pub fn candidate(&self) -> Candidate {
        Candidate::new(
            self.key.clone(),
            &[&self.name, self.name_ru.as_deref().unwrap_or_default()],
        )
    }
}

pub fn categories(calls: &mut impl Calls) -> Result<Vec<Category>, CliError> {
    let answer = calls.call("list_categories", &json!({}))?;
    Ok(rows(answer, "list_categories")?
        .iter()
        .map(Category::from_row)
        .collect())
}

/// How a category key is shown when the list could not be read.
pub fn category_label(known: &[Category], key: &str) -> Value {
    if key.is_empty() {
        return json!({ "key": "", "name": "no category" });
    }
    match known.iter().find(|category| category.key == key) {
        Some(category) => {
            let mut value = json!({ "key": key, "name": category.name });
            if let Some(russian) = &category.name_ru {
                value["name_ru"] = json!(russian);
            }
            value
        }
        None => match builtin::names_of(key) {
            Some((english, russian)) => json!({ "key": key, "name": english, "name_ru": russian }),
            None => json!({ "key": key, "name": key }),
        },
    }
}

pub fn products(calls: &mut impl Calls) -> Result<Vec<Value>, CliError> {
    let answer = calls.call("list_products", &json!({}))?;
    rows(answer, "list_products")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_built_in_category_has_both_names_and_a_label_wins() {
        let list = Category::from_row(
            &json!({ "key": "groceries", "name": null, "group": "daily", "parent": null, "archived": false }),
        );
        assert_eq!(
            (list.name.as_str(), list.name_ru.as_deref()),
            ("Groceries", Some("Продукты"))
        );
        let own = Category::from_row(
            &json!({ "key": "c-9", "name": "Кофе", "group": "daily", "parent": "groceries", "archived": false }),
        );
        assert_eq!((own.name.as_str(), own.name_ru), ("Кофе", None));
        assert_eq!(category_label(&[], "taxi")["name_ru"], "Такси");
        assert_eq!(category_label(&[], "c-404")["name"], "c-404");
    }

    #[test]
    fn an_account_knows_its_one_currency() {
        let bound = Account::from_row(
            &json!({ "id": "s-1", "name": "Euro card", "kind": "bank", "binding": { "asset": { "symbol": "eur", "chain": "fiat" } }, "purpose": "everyday", "crypto_account_id": null }),
        );
        assert_eq!(bound.currency.as_deref(), Some("EUR"));
        assert!(bound.fiat);
        let any = Account::from_row(
            &json!({ "id": "s-2", "name": "Cash", "kind": "cash", "binding": "any", "crypto_account_id": "x" }),
        );
        assert_eq!(any.currency, None);
        assert!(any.fiat);
        let exchange = Account::from_row(
            &json!({ "id": "s-3", "name": "Bybit", "kind": "exchange", "binding": "any", "crypto_account_id": null }),
        );
        assert!(!exchange.fiat, "an exchange wallet holds no fiat");
        assert!(any.crypto);
    }
}
