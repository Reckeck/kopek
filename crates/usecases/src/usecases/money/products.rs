//! Scenarios of the product directory (purchase-items W2): each decides in `money::products`, then ends in one
//! `vault.transact`, so every change (a merge or an adopted title included) is one undoable step. The reads are
//! there too; the budget block is `reports::product_spending`.

use crate::error::{Error, Result};
use crate::ipc_contract::{ProductDraft, UpdateProductInput};
use crate::model::vault::now_iso;
use crate::money::products::{
    check_name, clean_name, find_product, product_named, product_uses, title_matches,
};
use crate::service::Session;
use kopek_model::Product;

fn check_category(vault: &Session, category_id: Option<&str>) -> Result<Option<String>> {
    let Some(key) = category_id.map(str::trim).filter(|key| !key.is_empty()) else {
        return Ok(None);
    };
    if !vault
        .doc
        .categories
        .iter()
        .any(|category| category.key == key)
    {
        return Err(Error::Missing(format!("category {key}")));
    }
    Ok(Some(key.to_owned()))
}

fn clean_unit(unit: Option<&str>) -> Option<String> {
    unit.map(clean_name).filter(|unit| !unit.is_empty())
}

fn existing(vault: &Session, id: &str) -> Result<Product> {
    find_product(&vault.doc, id)
        .cloned()
        .ok_or_else(|| Error::Missing(format!("product {id}")))
}

/// W2.1: a new product; a name already in the directory (case and spaces aside) returns that product unchanged.
pub fn create_product(vault: &mut Session, draft: ProductDraft) -> Result<Product> {
    if let Some(found) = product_named(&vault.doc, &draft.name) {
        return Ok(found.clone());
    }
    let product = Product {
        id: uuid::Uuid::new_v4().to_string(),
        name: check_name(&vault.doc, &draft.name, None)?,
        unit: clean_unit(draft.unit.as_deref()),
        category_id: check_category(vault, draft.category_id.as_deref())?,
        archived: false,
        created_at: now_iso(),
    };
    vault.transact(|tx| {
        tx.collection::<Product>().insert(product.clone())?;
        Ok(product)
    })
}

/// W2.5: rename (the name stays unique), set the unit and the default category, archive or bring back. A field left
/// `None` is kept; an empty unit or category clears it.
pub fn update_product(vault: &mut Session, input: UpdateProductInput) -> Result<Product> {
    let mut product = existing(vault, &input.id)?;
    if let Some(name) = &input.name {
        product.name = check_name(&vault.doc, name, Some(&input.id))?;
    }
    if let Some(unit) = &input.unit {
        product.unit = clean_unit(Some(unit));
    }
    if let Some(category) = &input.category_id {
        product.category_id = check_category(vault, Some(category))?;
    }
    if let Some(archived) = input.archived {
        product.archived = archived;
    }
    vault.transact(|tx| {
        tx.collection::<Product>()
            .update(&product.id, |slot| *slot = product.clone())?;
        Ok(product)
    })
}

/// W2.5: `from` is merged into `into`: every line of `from` points at `into`, and `from` is gone (its name is not
/// kept). The lines keep their titles.
pub fn merge_products(vault: &mut Session, from: &str, into: &str) -> Result<Product> {
    if from == into {
        return Err(Error::InvalidInput(
            "a product cannot be merged into itself".into(),
        ));
    }
    existing(vault, from)?;
    let target = existing(vault, into)?;
    let uses = product_uses(&vault.doc, from);
    vault.transact(|tx| {
        for index in &uses {
            for line in &mut tx.doc_mut().transactions[*index].meta_mut().items {
                if line.product_id.as_deref() == Some(from) {
                    line.product_id = Some(into.to_owned());
                }
            }
        }
        tx.touch_if(!uses.is_empty());
        tx.collection::<Product>().remove(from)?;
        Ok(target)
    })
}

/// W2.2: an old free title becomes a product (or joins the one of that name), and every line with exactly that title
/// (trimmed, case aside) and no product yet points at it. One step.
pub fn adopt_title(vault: &mut Session, draft: ProductDraft) -> Result<Product> {
    let wanted = draft.name.trim().to_lowercase();
    if wanted.is_empty() {
        return Err(Error::InvalidInput("a product needs a name".into()));
    }
    let found = product_named(&vault.doc, &draft.name).cloned();
    let product = match found {
        Some(product) => product,
        None => Product {
            id: uuid::Uuid::new_v4().to_string(),
            name: check_name(&vault.doc, &draft.name, None)?,
            unit: clean_unit(draft.unit.as_deref()),
            category_id: check_category(vault, draft.category_id.as_deref())?,
            archived: false,
            created_at: now_iso(),
        },
    };
    let is_new = find_product(&vault.doc, &product.id).is_none();
    let matches = title_matches(&vault.doc, &draft.name);
    vault.transact(|tx| {
        if is_new {
            tx.collection::<Product>().insert(product.clone())?;
        }
        for index in &matches {
            for line in &mut tx.doc_mut().transactions[*index].meta_mut().items {
                if line.product_id.is_none() && line.title.trim().to_lowercase() == wanted {
                    line.product_id = Some(product.id.clone());
                }
            }
        }
        tx.touch_if(!matches.is_empty());
        Ok(product)
    })
}

/// W2.4: «Товары» of a budget category in a month, read like the Budget page.
pub fn products_spending(
    vault: &Session,
    input: &crate::ipc_contract::ProductsSpendingInput,
    zone: &str,
) -> Result<crate::reports::product_spending::ProductsSpending> {
    let basis = match input.basis.unwrap_or_default() {
        kopek_model::ReportBasis::Period => crate::planning::flows::Basis::Period,
        kopek_model::ReportBasis::MoneyDate => crate::planning::flows::Basis::MoneyDate,
    };
    crate::reports::product_spending::products_spending(
        &vault.books(),
        &input.category_id,
        &input.month,
        basis,
        zone,
    )
}

/// W2.3: the last list at the payee given, else in the category.
pub fn last_purchase_list(
    vault: &Session,
    input: &crate::ipc_contract::LastPurchaseListInput,
) -> Option<crate::money::products::LastPurchaseList> {
    use crate::money::products::{contact_place_key, raw_place};
    let place = match (&input.contact_id, &input.payee) {
        (Some(contact), _) if !contact.is_empty() => Some(contact_place_key(contact)),
        (_, Some(payee)) if !payee.trim().is_empty() => Some(raw_place(payee).key),
        _ => None,
    };
    crate::money::products::last_purchase_list(
        &vault.doc,
        place.as_deref(),
        input.category_id.as_deref().filter(|key| !key.is_empty()),
    )
}
