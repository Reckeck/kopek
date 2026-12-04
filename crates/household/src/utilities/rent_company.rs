//! The company a home is paid through: which past payments of its items still
//! have no contact, so that linking one can offer to attach them.

use kopek_model::{Transaction, VaultDoc};

use super::items::payee_of;
use crate::property_links::item_payments;

/// The ids of the past payments of the home's items (rent and utilities) that name no contact
/// yet. Nothing while the home's rent has no company linked.
pub fn unlinked_payment_ids(doc: &VaultDoc, property_id: &str) -> Vec<String> {
    if payee_of(doc, property_id).is_none() {
        return Vec::new();
    }
    doc.utility_items
        .iter()
        .filter(|item| item.property_id == property_id)
        .flat_map(|item| item_payments(doc, item))
        .filter(|payment| payment.meta.contact_id.is_none())
        .map(|payment| payment.meta.id.clone())
        .collect()
}

/// Point every payment of `ids` at `contact_id`; returns how many changed.
pub fn link_payments(doc: &mut VaultDoc, ids: &[String], contact_id: &str) -> usize {
    let mut changed = 0;
    for tx in doc.transactions.iter_mut() {
        if let Transaction::Payment(payment) = tx
            && ids.contains(&payment.meta.id)
        {
            payment.meta.contact_id = Some(contact_id.to_string());
            changed += 1;
        }
    }
    changed
}
