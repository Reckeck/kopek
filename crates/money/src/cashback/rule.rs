//! The checks of a cashback rule (V17) and of a cashback link (V18): what `set_cashback_rule` and every write of an
//! income carrying `cashback_for` refuse. Pure.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_model::{CashbackRule, Transaction, VaultDoc};

const MAX_PERCENT: u32 = 100;

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn check_cap(cap: Option<Amount>, what: &str) -> Result<()> {
    match cap {
        Some(value) if value.is_negative() => {
            Err(Error::InvalidInput(format!("{what} must not be negative")))
        }
        _ => Ok(()),
    }
}

/// A rule is valid when the percent is within 0..=100, no cap is negative, and the account it pays to is an own live
/// one that accepts the pay asset.
pub fn check_rule(doc: &VaultDoc, rule: &CashbackRule) -> Result<()> {
    if rule.percent.is_negative() || rule.percent > Amount::from(MAX_PERCENT) {
        return Err(invalid("the cashback percent must be between 0 and 100"));
    }
    check_cap(rule.per_operation_cap, "the cap per operation")?;
    check_cap(rule.per_month_cap, "the cap per month")?;
    check_cap(rule.min_purchase, "the minimum purchase")?;
    if let Some(store_id) = &rule.pay_store_id {
        let store = doc
            .stores
            .iter()
            .find(|store| &store.id == store_id && !store.archived)
            .ok_or_else(|| invalid("the cashback must be paid to one of your accounts"))?;
        if let Some(asset) = &rule.pay_asset
            && !store.binding.admits(asset)
        {
            return Err(invalid("that account does not hold the cashback asset"));
        }
    }
    Ok(())
}

/// The link of a cashback income (V18): only an income names a purchase. A purchase that is gone is not an error,
/// it reads as unlinked.
pub fn check_cashback_link(tx: &Transaction) -> Result<()> {
    if tx.meta().cashback_for.is_some() && !matches!(tx, Transaction::Topup(_)) {
        return Err(invalid("only an income can be the cashback of a purchase"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::{AssetRef, Binding, Store, StoreKind};
    use kopek_testkit::builders::topup;

    fn rule() -> CashbackRule {
        CashbackRule {
            percent: Amount::parse("5").unwrap(),
            per_operation_cap: None,
            per_month_cap: None,
            min_purchase: None,
            excluded_categories: Vec::new(),
            pay_asset: None,
            pay_store_id: None,
            delay_days: 0,
        }
    }

    fn doc() -> VaultDoc {
        let mut doc = VaultDoc::default();
        let mut own = Store::new("Bonus", StoreKind::Bank, "#000");
        own.id = "bonus".into();
        own.binding = Binding::Asset(AssetRef::fiat("THB", "Baht"));
        let mut old = Store::new("Old", StoreKind::Bank, "#000");
        old.id = "old".into();
        old.archived = true;
        doc.stores = vec![own, old];
        doc
    }

    #[test]
    fn cashback_rule_percent_must_be_in_range() {
        let doc = doc();
        assert!(check_rule(&doc, &rule()).is_ok());
        for bad in ["-1", "100.5"] {
            let mut wrong = rule();
            wrong.percent = Amount::parse(bad).unwrap();
            assert!(check_rule(&doc, &wrong).is_err(), "{bad}");
        }
    }

    #[test]
    fn cashback_rule_caps_must_not_be_negative() {
        let doc = doc();
        let negative = Some(Amount::parse("-1").unwrap());
        for edit in [
            |rule: &mut CashbackRule, value| rule.per_operation_cap = value,
            |rule: &mut CashbackRule, value| rule.per_month_cap = value,
            |rule: &mut CashbackRule, value| rule.min_purchase = value,
        ] {
            let mut wrong = rule();
            edit(&mut wrong, negative);
            assert!(check_rule(&doc, &wrong).is_err());
        }
    }

    #[test]
    fn cashback_rule_pays_to_an_own_live_account_that_holds_the_asset() {
        let doc = doc();
        let mut paying = rule();
        paying.pay_store_id = Some("bonus".into());
        paying.pay_asset = Some(AssetRef::fiat("THB", "Baht"));
        assert!(check_rule(&doc, &paying).is_ok());
        paying.pay_asset = Some(AssetRef::fiat("USD", "Dollar"));
        assert!(check_rule(&doc, &paying).is_err(), "bound to THB");
        paying.pay_store_id = Some("old".into());
        assert!(check_rule(&doc, &paying).is_err(), "archived");
        paying.pay_store_id = Some("nobody".into());
        assert!(check_rule(&doc, &paying).is_err(), "not own");
    }

    #[test]
    fn cashback_link_is_for_an_income_only() {
        let mut income = topup("card", "1");
        income.meta_mut().cashback_for = Some("p1".into());
        assert!(check_cashback_link(&income).is_ok());
        let mut payment = crate::cashback::link::tests::purchase("p2");
        payment.meta_mut().cashback_for = Some("p1".into());
        assert!(check_cashback_link(&payment).is_err());
    }
}
