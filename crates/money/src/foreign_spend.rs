//! The «payment in another currency» setting of an account (card-fx D4): who may carry it, what a valid one is and
//! which account's setting a card inherits. Pure.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_model::{ForeignSpend, Store, StoreKind, VaultDoc};

const MAX_PERCENT: u32 = 100;
const MAX_PARENTS: usize = 8;

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

/// Accounts a card can pay from: a bank, an exchange, a crypto wallet. Cash pays from a pocket; property, a loan and
/// a loyalty programme are not paid from.
pub fn can_pay_foreign(kind: StoreKind) -> bool {
    matches!(
        kind,
        StoreKind::Bank | StoreKind::Exchange | StoreKind::Crypto
    )
}

/// The setting is valid on an account that can pay; the fee is within 0..=100 and a named currency is not blank.
pub fn check_foreign_spend(store: &Store, setting: &ForeignSpend) -> Result<()> {
    if !can_pay_foreign(store.kind) {
        return Err(invalid(
            "paying in another currency is for a bank, an exchange or a wallet",
        ));
    }
    if let Some(currency) = &setting.currency
        && currency.trim().is_empty()
    {
        return Err(invalid("choose the currency of the payment"));
    }
    if let Some(fee) = setting.fee_percent
        && (fee.is_negative() || fee > Amount::from(MAX_PERCENT))
    {
        return Err(invalid("the conversion fee must be between 0 and 100"));
    }
    Ok(())
}

/// The setting that applies to `store_id`: its own, else the nearest parent's (a card inherits its wallet's).
pub fn foreign_spend_of<'doc>(doc: &'doc VaultDoc, store_id: &str) -> Option<&'doc ForeignSpend> {
    let mut current = doc.stores.iter().find(|store| store.id == store_id)?;
    for _ in 0..MAX_PARENTS {
        if let Some(setting) = &current.foreign_spend {
            return Some(setting);
        }
        let parent = current.parent_id.as_deref()?;
        current = doc.stores.iter().find(|store| store.id == parent)?;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setting(currency: Option<&str>, fee: Option<&str>) -> ForeignSpend {
        ForeignSpend {
            currency: currency.map(Into::into),
            fee_percent: fee.map(|raw| Amount::parse(raw).unwrap()),
        }
    }

    #[test]
    fn foreign_spend_is_for_accounts_that_can_pay() {
        let ok = setting(Some("thb"), Some("1.5"));
        for kind in [StoreKind::Bank, StoreKind::Exchange, StoreKind::Crypto] {
            assert!(check_foreign_spend(&Store::new("a", kind, "#000"), &ok).is_ok());
        }
        for kind in [
            StoreKind::Cash,
            StoreKind::Property,
            StoreKind::Liability,
            StoreKind::Loyalty,
        ] {
            assert!(check_foreign_spend(&Store::new("a", kind, "#000"), &ok).is_err());
        }
    }

    #[test]
    fn foreign_spend_fee_is_within_zero_and_a_hundred_and_currency_is_not_blank() {
        let bank = Store::new("a", StoreKind::Bank, "#000");
        for fee in ["0", "100", "2.5"] {
            assert!(
                check_foreign_spend(&bank, &setting(None, Some(fee))).is_ok(),
                "{fee}"
            );
        }
        for fee in ["-0.1", "100.5"] {
            assert!(
                check_foreign_spend(&bank, &setting(None, Some(fee))).is_err(),
                "{fee}"
            );
        }
        assert!(check_foreign_spend(&bank, &setting(Some("  "), None)).is_err());
        assert!(check_foreign_spend(&bank, &setting(None, None)).is_ok());
    }

    #[test]
    fn a_card_inherits_the_setting_of_its_wallet() {
        let mut wallet = Store::new("Bybit", StoreKind::Exchange, "#000");
        wallet.id = "parent".into();
        wallet.foreign_spend = Some(setting(Some("thb"), None));
        let mut card = Store::new("Card", StoreKind::Exchange, "#000");
        card.id = "card".into();
        card.parent_id = Some("parent".into());
        let mut other = Store::new("Own", StoreKind::Exchange, "#000");
        other.id = "own".into();
        other.parent_id = Some("parent".into());
        other.foreign_spend = Some(setting(Some("eur"), None));
        let doc = VaultDoc {
            stores: vec![wallet, card, other],
            ..VaultDoc::default()
        };
        assert_eq!(
            foreign_spend_of(&doc, "card").unwrap().currency.as_deref(),
            Some("thb")
        );
        assert_eq!(
            foreign_spend_of(&doc, "own").unwrap().currency.as_deref(),
            Some("eur")
        );
        assert!(foreign_spend_of(&doc, "nobody").is_none());
    }
}
