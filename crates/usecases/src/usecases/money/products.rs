//! Scenarios of the product directory (purchase-items W2): each decides in `money::products`, then ends in one
//! `vault.transact`, so every change (a merge or an adopted title included) is one step. A merge, a delete and an
//! edit that takes lines also keep the document before them: `undo_store_change` brings every line back by the token.
//! The reads are there too; the budget block is `reports::product_spending`.

use crate::error::{Error, Result};
use crate::ipc_contract::{MergedProducts, ProductDraft, UpdateProductInput, UpdatedProduct};
use crate::kernel::tx::Tx;
use crate::model::vault::now_iso;
use crate::money::products::{
    check_name, clean_name, find_product, link_free_lines, normalize_name, product_named,
    product_uses, title_matches,
};
use crate::service::Session;
use crate::usecases::money::store_change::transact_remembered;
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
/// The free lines titled so are linked to it: every read takes them as its lines anyway (W3.12a), the link keeps them
/// when the product is renamed or archived.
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
        link_free_lines(tx.doc_mut(), &product.name, &product.id);
        Ok(product)
    })
}

/// W2.5: rename (the name stays unique), set the unit and the default category, archive or bring back. A field left
/// `None` is kept; an empty unit or category clears it.
///
/// A new name takes lines: the free ones titled by the old name, which were read as this product and would be lost
/// with it, and the free ones titled by the new. Only then the document before is kept and a token returned: putting
/// the old name back would leave those lines with the product. Any other edit is undone by the reverse edit, so it
/// neither copies the document nor takes the one place `undo_store_change` has (W3.10a).
pub fn update_product(vault: &mut Session, input: UpdateProductInput) -> Result<UpdatedProduct> {
    let before = existing(vault, &input.id)?;
    let mut product = before.clone();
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
    let renamed = normalize_name(&before.name) != normalize_name(&product.name);
    let names: Vec<&str> = [&before, &product]
        .into_iter()
        .filter(|named| renamed && !named.archived)
        .map(|named| named.name.as_str())
        .filter(|name| !title_matches(&vault.doc, name).is_empty())
        .collect();
    let write = |tx: &mut Tx<'_>| {
        for name in &names {
            link_free_lines(tx.doc_mut(), name, &product.id);
        }
        tx.collection::<Product>()
            .update(&product.id, |slot| *slot = product.clone())
    };
    let undo_token = if names.is_empty() {
        vault.transact(write)?;
        None
    } else {
        Some(transact_remembered(vault, write)?)
    };
    Ok(UpdatedProduct {
        product,
        undo_token,
    })
}

/// W2.5: `from` is merged into `into`: every line of `from`, the free ones titled by its name included, points at
/// `into`, and `from` is gone (its name is not kept). The lines keep their titles. Undone by `undo_store_change` with
/// the returned token (W3.10).
pub fn merge_products(vault: &mut Session, from: &str, into: &str) -> Result<MergedProducts> {
    if from == into {
        return Err(Error::InvalidInput(
            "a product cannot be merged into itself".into(),
        ));
    }
    let source = existing(vault, from)?;
    let target = existing(vault, into)?;
    let uses = product_uses(&vault.doc, from);
    let undo_token = transact_remembered(vault, |tx| {
        for index in &uses {
            for line in &mut tx.doc_mut().transactions[*index].meta_mut().items {
                if line.product_id.as_deref() == Some(from) {
                    line.product_id = Some(into.to_owned());
                }
            }
        }
        if !source.archived {
            link_free_lines(tx.doc_mut(), &source.name, into);
        }
        tx.collection::<Product>().remove(from)?;
        Ok(())
    })?;
    Ok(MergedProducts {
        product: target,
        undo_token,
    })
}

/// W3.10: the product goes, its lines stay with their prices and quantities. A line without a title takes the product's
/// name, so that what was bought is still told. Undone by `undo_store_change` with the returned token.
pub fn delete_product(vault: &mut Session, id: &str) -> Result<String> {
    let product = existing(vault, id)?;
    let uses = product_uses(&vault.doc, id);
    transact_remembered(vault, |tx| {
        for index in &uses {
            for line in &mut tx.doc_mut().transactions[*index].meta_mut().items {
                if line.product_id.as_deref() != Some(id) {
                    continue;
                }
                line.product_id = None;
                if line.title.trim().is_empty() {
                    line.title.clone_from(&product.name);
                }
            }
        }
        tx.touch_if(!uses.is_empty());
        tx.collection::<Product>().remove(id)?;
        Ok(())
    })
}

/// W2.2: an old free title becomes a product (or joins the one of that name), and every line with exactly that title
/// (case and spaces aside) and no product yet points at it. One step.
pub fn adopt_title(vault: &mut Session, draft: ProductDraft) -> Result<Product> {
    if draft.name.trim().is_empty() {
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
    vault.transact(|tx| {
        if is_new {
            tx.collection::<Product>().insert(product.clone())?;
        }
        let linked = link_free_lines(tx.doc_mut(), &draft.name, &product.id);
        tx.touch_if(linked > 0);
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

/// W3: «Моя инфляция» over the 12 month steps ending in the asked month.
pub fn personal_inflation(
    vault: &Session,
    input: &crate::ipc_contract::PersonalInflationInput,
    zone: &str,
) -> Result<crate::reports::personal_inflation::PersonalInflation> {
    crate::reports::personal_inflation::personal_inflation(&vault.doc, &input.month, zone)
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
