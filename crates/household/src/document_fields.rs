//! `{issuer.tax_id}`-style fields in a template block's own words (T146, the field picker): filled from the
//! document and the parties when the sheet is drawn. An unknown field stays as typed, so a typo shows on paper
//! and in «Проверить» instead of vanishing.

use kopek_model::{Document, PartySnapshot};

fn value_of(
    name: &str,
    doc: &Document,
    issuer: &PartySnapshot,
    client: &PartySnapshot,
) -> Option<String> {
    let party = |who: &PartySnapshot, field: &str| -> Option<String> {
        Some(match field {
            "name" => who.name.clone(),
            "tax_id" => who.requisites.tax_id.clone(),
            "address" => who.requisites.legal_address.clone(),
            "bank" => who.requisites.bank.bank_name.clone(),
            _ => return None,
        })
    };
    let (scope, field) = name.split_once('.')?;
    match scope {
        "issuer" => party(issuer, field),
        "client" => party(client, field),
        "document" => Some(match field {
            "number" => doc
                .issue
                .as_ref()
                .map(|issue| issue.number.clone())
                .unwrap_or_default(),
            "date" => doc.date.clone(),
            "due" => doc.due_at.clone().unwrap_or_default(),
            "total" => format!("{} {}", doc.total(), doc.currency.to_uppercase()),
            _ => return None,
        }),
        _ => None,
    }
}

/// The block's text with every known `{scope.field}` replaced.
pub fn fill_fields(
    text: &str,
    doc: &Document,
    issuer: &PartySnapshot,
    client: &PartySnapshot,
) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(open) = rest.find('{') {
        out.push_str(&rest[..open]);
        let after = &rest[open + 1..];
        match after.find('}') {
            Some(close) => {
                let name = &after[..close];
                match value_of(name, doc, issuer, client) {
                    Some(value) => out.push_str(&value),
                    None => {
                        out.push('{');
                        out.push_str(name);
                        out.push('}');
                    }
                }
                rest = &after[close + 1..];
            }
            None => {
                out.push_str(&rest[open..]);
                rest = "";
            }
        }
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fields_are_filled_and_unknown_ones_stay() {
        let doc = Document {
            date: "2026-12-01".into(),
            due_at: Some("2026-12-15".into()),
            currency: "rub".into(),
            ..Document::default()
        };
        let mut client = PartySnapshot {
            name: "ООО «Ромашка»".into(),
            ..PartySnapshot::default()
        };
        client.requisites.tax_id = "7701234567".into();
        let text = "{client.name}, ИНН {client.tax_id}; до {document.due}; {bank.iban} {open";
        assert_eq!(
            fill_fields(text, &doc, &PartySnapshot::default(), &client),
            "ООО «Ромашка», ИНН 7701234567; до 2026-12-15; {bank.iban} {open"
        );
    }
}
