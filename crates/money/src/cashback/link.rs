//! The link between a purchase and its cashback (receipt-tax-cashback D8). The income carries `TxMeta.cashback_for`,
//! an expected item `purchase_tx_id`; the purchase carries nothing, so «its cashback» is looked up. An id whose
//! purchase is gone (or is not a payment) reads as unlinked everywhere.

use std::collections::{HashMap, HashSet};

use kopek_model::{ExpectedItem, Transaction, VaultDoc};

/// The cashback of one purchase: confirmed incomes and still-open expected items.
#[derive(Debug, Default, Clone)]
pub struct PurchaseCashback<'doc> {
    pub confirmed: Vec<&'doc Transaction>,
    pub expected: Vec<&'doc ExpectedItem>,
}

impl PurchaseCashback<'_> {
    pub fn is_empty(&self) -> bool {
        self.confirmed.is_empty() && self.expected.is_empty()
    }
}

/// Every link of a document, found in one pass: a request asks for many purchases, none scans the vault again.
#[derive(Debug, Default)]
pub struct CashbackIndex<'doc> {
    confirmed: HashMap<&'doc str, Vec<&'doc Transaction>>,
    expected: HashMap<&'doc str, Vec<&'doc ExpectedItem>>,
}

impl<'doc> CashbackIndex<'doc> {
    pub fn build(doc: &'doc VaultDoc) -> Self {
        let purchases: HashSet<&str> = doc
            .transactions
            .iter()
            .filter(|tx| matches!(tx, Transaction::Payment(_)))
            .map(|tx| tx.meta().id.as_str())
            .collect();
        let mut index = Self::default();
        for tx in &doc.transactions {
            let Some(purchase) = tx.meta().cashback_for.as_deref() else {
                continue;
            };
            if matches!(tx, Transaction::Topup(_)) && purchases.contains(purchase) {
                index.confirmed.entry(purchase).or_default().push(tx);
            }
        }
        for item in doc.expected.iter().filter(|item| item.state.open()) {
            if let Some(purchase) = item.purchase_tx_id.as_deref()
                && purchases.contains(purchase)
            {
                index.expected.entry(purchase).or_default().push(item);
            }
        }
        index
    }

    pub fn of(&self, purchase_id: &str) -> PurchaseCashback<'doc> {
        PurchaseCashback {
            confirmed: self.confirmed.get(purchase_id).cloned().unwrap_or_default(),
            expected: self.expected.get(purchase_id).cloned().unwrap_or_default(),
        }
    }
}

/// The cashback of one purchase: incomes linked by `cashback_for` and the open expected items.
pub fn cashback_of<'doc>(doc: &'doc VaultDoc, purchase_id: &str) -> PurchaseCashback<'doc> {
    CashbackIndex::build(doc).of(purchase_id)
}

/// A Topup whose `cashback_for` names an existing payment. A dangling id is not a link.
pub fn linked_purchase<'doc>(doc: &'doc VaultDoc, tx: &Transaction) -> Option<&'doc Transaction> {
    let purchase_id = tx.meta().cashback_for.as_deref()?;
    if !matches!(tx, Transaction::Topup(_)) {
        return None;
    }
    doc.transactions
        .iter()
        .find(|candidate| candidate.meta().id == purchase_id)
        .filter(|candidate| matches!(candidate, Transaction::Payment(_)))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use kopek_base::Amount;
    use kopek_model::{AssetRef, ExpectedKind, ExpectedState, KindDetails, PaymentTx, PriceStamp};
    use kopek_testkit::builders::topup;

    pub(crate) fn purchase(id: &str) -> Transaction {
        let mut meta = kopek_model::TxMeta::new("lunch");
        meta.id = id.into();
        Transaction::Payment(PaymentTx {
            meta,
            store_id: "card".into(),
            asset: AssetRef::fiat("USD", "US Dollar"),
            amount: Amount::parse("36").unwrap(),
            fee: None,
            to: None,
            details: KindDetails::default(),
            price: PriceStamp::default(),
        })
    }

    pub(crate) fn cashback_income(id: &str, purchase: &str) -> Transaction {
        let mut tx = topup("card", "1");
        tx.meta_mut().id = id.into();
        tx.meta_mut().cashback_for = Some(purchase.into());
        tx
    }

    fn expected(id: &str, purchase: &str, state: ExpectedState) -> ExpectedItem {
        ExpectedItem {
            id: id.into(),
            kind: ExpectedKind::Income,
            from: None,
            to_store_id: "card".into(),
            asset: AssetRef::fiat("USD", "US Dollar"),
            amount: Amount::parse("1").unwrap(),
            earliest: "2026-12-01".into(),
            latest: "2026-12-10".into(),
            state,
            reserve: false,
            settled_tx_id: None,
            source: None,
            purchase_tx_id: Some(purchase.into()),
            note: String::new(),
            created_at: "2026-12-01T00:00:00Z".into(),
        }
    }

    #[test]
    fn cashback_of_finds_linked_incomes_and_open_expected_items() {
        let doc = VaultDoc {
            transactions: vec![
                purchase("p1"),
                cashback_income("c1", "p1"),
                cashback_income("c2", "p1"),
                cashback_income("other", "p2"),
            ],
            expected: vec![
                expected("e1", "p1", ExpectedState::Planned),
                expected("e2", "p1", ExpectedState::Arrived),
                expected("e3", "p1", ExpectedState::Cancelled),
            ],
            ..VaultDoc::default()
        };
        let found = cashback_of(&doc, "p1");
        assert_eq!(found.confirmed.len(), 2);
        assert_eq!(found.expected.len(), 1, "only the open item is expected");
        assert!(
            cashback_of(&doc, "p2").is_empty(),
            "p2 is not a purchase here"
        );
    }

    #[test]
    fn a_dangling_link_reads_as_unlinked() {
        let income = cashback_income("c1", "gone");
        let mut doc = VaultDoc {
            transactions: vec![income.clone()],
            ..VaultDoc::default()
        };
        assert!(linked_purchase(&doc, &income).is_none());
        doc.transactions.push(purchase("gone"));
        assert!(linked_purchase(&doc, &income).is_some());
    }

    #[test]
    fn an_income_that_is_not_a_topup_is_never_a_cashback() {
        let mut doc = VaultDoc::default();
        let mut payment = purchase("p9");
        payment.meta_mut().cashback_for = Some("p1".into());
        doc.transactions = vec![purchase("p1"), payment.clone()];
        assert!(cashback_of(&doc, "p1").is_empty());
        assert!(linked_purchase(&doc, &payment).is_none());
    }
}
