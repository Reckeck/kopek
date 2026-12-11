//! What the crypto module refuses to store, whichever way the data arrives.
//!
//! An event whose hash or address is empty cannot be refreshed, deduplicated
//! or shown, and a record whose key is empty cannot even be synced: it must
//! not reach the document. The rules live here once, so the three ways in —
//! a source's answer being applied, a sync batch being received, and the raw
//! JSON editor saving a document — all refuse the same thing.
//!
//! [`validate_section`] is the whole-document check those last two use; the
//! `validate` methods are what an `apply` calls per record.

use kopek_base::error::{Error, Result};
use kopek_model::VaultDoc;
use kopek_model::{
    AttachedPurchase, CryptoAccount, CryptoCursor, CryptoLeg, CryptoOverride, CryptoPosition,
    CryptoPurchase, CryptoSnapshot, CryptoToken, CryptoTx, CryptoWipe, TrackingRef,
};

/// What a stored crypto record refuses: an empty key or blank identifying field.
pub trait Validate {
    fn validate(&self) -> Result<()>;
}

fn invalid(message: impl Into<String>) -> Error {
    Error::InvalidInput(message.into())
}

/// A field that identifies a record must not be empty or blank.
fn present(value: &str, what: &str) -> Result<()> {
    if value.trim().is_empty() {
        return Err(invalid(format!("crypto: {what} must not be empty")));
    }
    Ok(())
}

impl Validate for TrackingRef {
    /// Refuse an origin that names nothing: an empty hash, address, position
    /// or fill id cannot be fetched again or deduplicated.
    fn validate(&self) -> Result<()> {
        match self {
            TrackingRef::ChainTx { hash, .. } => present(hash, "a transaction hash"),
            TrackingRef::Address { address, .. } => present(address, "an address"),
            TrackingRef::Position { protocol, id, .. } => {
                present(protocol, "a protocol")?;
                present(id, "a position id")
            }
            TrackingRef::ExchangeHistory { exchange, exec_id } => {
                present(exchange, "an exchange")?;
                present(exec_id, "a fill id")
            }
        }
    }
}

impl Validate for CryptoLeg {
    fn validate(&self) -> Result<()> {
        if let kopek_model::CryptoAsset::Token(token) = &self.asset {
            present(&token.contract, "a token contract")?;
        }
        Ok(())
    }
}

impl Validate for CryptoTx {
    /// Refuse an operation that cannot be identified or re-read.
    fn validate(&self) -> Result<()> {
        present(&self.id, "an operation id")?;
        present(&self.account_id, "an operation's account")?;
        present(&self.time, "an operation's time")?;
        self.tracking.validate()?;
        for leg in &self.legs {
            leg.validate()?;
        }
        if let Some(purchase) = &self.purchase {
            purchase.validate()?;
        }
        Ok(())
    }
}

/// Longest currency code or ticker a purchase may carry.
const MAX_CURRENCY_LEN: usize = 16;
/// Longest shop name, country or category code a purchase may carry.
const MAX_PURCHASE_TEXT_LEN: usize = 200;

impl Validate for CryptoPurchase {
    /// Refuse a purchase that states a negative or unbounded amount, or a text too long to be one.
    fn validate(&self) -> Result<()> {
        for amount in self.amounts().into_iter().flatten() {
            if amount.is_negative() || !amount.within_input_bound() {
                return Err(invalid("crypto: a purchase amount is out of range"));
            }
        }
        let currencies = [
            ("a price currency", &self.price_currency),
            ("a charged currency", &self.charged_currency),
        ];
        for (what, currency) in currencies {
            if currency
                .as_deref()
                .is_some_and(|text| text.chars().count() > MAX_CURRENCY_LEN)
            {
                return Err(invalid(format!("crypto: {what} is too long")));
            }
        }
        for (what, text) in [
            ("a shop", &self.shop),
            ("a country", &self.country),
            ("a city", &self.city),
            ("a merchant category", &self.mcc),
        ] {
            if text
                .as_deref()
                .is_some_and(|text| text.chars().count() > MAX_PURCHASE_TEXT_LEN)
            {
                return Err(invalid(format!("crypto: {what} is too long")));
            }
        }
        Ok(())
    }
}

impl Validate for CryptoAccount {
    fn validate(&self) -> Result<()> {
        present(&self.id, "an account id")?;
        present(&self.name, "an account name")?;
        present(&self.address, "an address")
    }
}

impl Validate for CryptoToken {
    fn validate(&self) -> Result<()> {
        present(&self.contract, "a token contract")?;
        present(&self.symbol, "a token symbol")
    }
}

impl Validate for CryptoOverride {
    fn validate(&self) -> Result<()> {
        present(&self.id, "a correction id")?;
        present(&self.event_id, "the operation a correction belongs to")?;
        if let Some(attached) = &self.attached {
            attached.validate()?;
        }
        Ok(())
    }
}

impl Validate for AttachedPurchase {
    /// The price is positive and bounded, the currency is named (as a receipt's is) and as short as a source's, the
    /// shop is not blank and as short as a source's.
    fn validate(&self) -> Result<()> {
        if !self.price.is_positive() || !self.price.within_input_bound() {
            return Err(invalid("crypto: the price of a purchase must be positive"));
        }
        let currency = self.price_currency.trim();
        if currency.is_empty() || currency.chars().count() > MAX_CURRENCY_LEN {
            return Err(invalid("crypto: choose the currency of the price"));
        }
        if let Some(shop) = &self.shop
            && (shop.trim().is_empty() || shop.chars().count() > MAX_PURCHASE_TEXT_LEN)
        {
            return Err(invalid("crypto: the shop is empty or too long"));
        }
        Ok(())
    }
}

impl Validate for CryptoPosition {
    fn validate(&self) -> Result<()> {
        present(&self.id, "a position id")?;
        present(&self.account_id, "a position's account")?;
        present(&self.protocol, "a protocol")?;
        for leg in &self.legs {
            leg.validate()?;
        }
        Ok(())
    }
}

impl Validate for CryptoSnapshot {
    fn validate(&self) -> Result<()> {
        present(&self.id, "a snapshot id")?;
        present(&self.at, "a snapshot's time")
    }
}

impl Validate for CryptoCursor {
    fn validate(&self) -> Result<()> {
        present(&self.id, "a cursor id")?;
        present(&self.source, "a cursor's source")?;
        present(&self.account_id, "a cursor's account")
    }
}

impl Validate for CryptoWipe {
    fn validate(&self) -> Result<()> {
        present(&self.id, "a wipe id")?;
        present(&self.at, "a wipe's time")
    }
}

/// Every crypto record of a whole document.
///
/// Used where a document arrives at once instead of record by record: a sync
/// batch being received and the raw JSON editor saving.
pub fn validate_section(doc: &VaultDoc) -> Result<()> {
    for account in &doc.crypto_accounts {
        account.validate()?;
    }
    for event in &doc.crypto_events {
        event.validate()?;
    }
    for token in &doc.crypto_tokens {
        token.validate()?;
    }
    for correction in &doc.crypto_overrides {
        correction.validate()?;
    }
    for position in &doc.crypto_positions {
        position.validate()?;
    }
    for snapshot in &doc.crypto_snapshots {
        snapshot.validate()?;
    }
    for cursor in &doc.crypto_cursors {
        cursor.validate()?;
    }
    for wipe in &doc.crypto_wiped_at {
        wipe.validate()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_base::Amount;
    use kopek_model::Chain;
    use kopek_model::{CryptoAsset, CryptoDirection, CryptoTxKind, TokenId};

    fn event(tracking: TrackingRef) -> CryptoTx {
        CryptoTx {
            id: "ev-1".into(),
            chain: Chain::Ethereum,
            account_id: "acc-1".into(),
            time: "2026-11-10T10:00:00Z".into(),
            block: None,
            from: "0xaaaa".into(),
            to: "0xbbbb".into(),
            legs: Vec::new(),
            gas: None,
            protocol: None,
            method: None,
            kind: CryptoTxKind::Transfer,
            raw: None,
            purchase: None,
            tracking,
        }
    }

    fn chain_tx(hash: &str) -> TrackingRef {
        TrackingRef::ChainTx {
            chain: Chain::Ethereum,
            hash: hash.into(),
        }
    }

    fn purchase() -> kopek_model::CryptoPurchase {
        kopek_model::CryptoPurchase {
            price: Some(Amount::parse("56").unwrap()),
            price_currency: Some("THB".into()),
            network_amount: Some(Amount::parse("1.57").unwrap()),
            fee: Some(Amount::parse("0.03").unwrap()),
            charged: Some(Amount::parse("1.60").unwrap()),
            charged_currency: Some("USD".into()),
            shop: Some("Invented Cafe".into()),
            country: Some("THA".into()),
            city: Some("Invented City".into()),
            mcc: Some("5814".into()),
            points: None,
            state: kopek_model::PurchaseState::Cleared,
        }
    }

    #[test]
    fn a_purchase_with_a_negative_or_oversized_field_is_refused() {
        let mut with_purchase = event(chain_tx("0xdead"));
        with_purchase.purchase = Some(purchase());
        assert!(with_purchase.validate().is_ok());
        let mut negative = purchase();
        negative.fee = Some(Amount::parse("-0.01").unwrap());
        let mut long_currency = purchase();
        long_currency.charged_currency = Some("X".repeat(17));
        let mut long_shop = purchase();
        long_shop.shop = Some("S".repeat(201));
        let mut long_city = purchase();
        long_city.city = Some("C".repeat(201));
        for bad in [negative, long_currency, long_shop, long_city] {
            let mut tx = event(chain_tx("0xdead"));
            tx.purchase = Some(bad);
            assert!(tx.validate().is_err());
        }
    }

    #[test]
    fn an_attached_purchase_needs_a_positive_price_a_currency_and_a_sane_shop() {
        let good = AttachedPurchase {
            price: Amount::parse("1050").unwrap(),
            price_currency: "THB".into(),
            shop: Some("Invented Shop".into()),
        };
        assert!(good.validate().is_ok());
        let cases = [
            AttachedPurchase {
                price: Amount::ZERO,
                ..good.clone()
            },
            AttachedPurchase {
                price: Amount::parse("-1").unwrap(),
                ..good.clone()
            },
            AttachedPurchase {
                price_currency: "  ".into(),
                ..good.clone()
            },
            AttachedPurchase {
                price_currency: "X".repeat(17),
                ..good.clone()
            },
            AttachedPurchase {
                shop: Some("  ".into()),
                ..good.clone()
            },
            AttachedPurchase {
                shop: Some("S".repeat(201)),
                ..good.clone()
            },
        ];
        for bad in cases {
            assert!(bad.validate().is_err(), "{bad:?}");
        }
    }

    #[test]
    fn an_empty_hash_is_refused() {
        let err = event(chain_tx(" ")).validate().expect_err("an empty hash");
        assert!(matches!(err, Error::InvalidInput(_)), "got {err:?}");
        assert_eq!(err.code(), "INVALID_INPUT");
        assert!(event(chain_tx("0xdead")).validate().is_ok());
    }

    #[test]
    fn an_empty_address_or_fill_is_refused() {
        for tracking in [
            TrackingRef::Address {
                chain: Chain::Ethereum,
                address: String::new(),
            },
            TrackingRef::ExchangeHistory {
                exchange: "bybit".into(),
                exec_id: String::new(),
            },
            TrackingRef::Position {
                protocol: "aave-v3".into(),
                chain: Chain::Ethereum,
                id: String::new(),
            },
        ] {
            assert!(tracking.validate().is_err(), "{tracking:?}");
        }
    }

    #[test]
    fn an_operation_without_an_account_or_a_time_is_refused() {
        let mut orphan = event(chain_tx("0xdead"));
        orphan.account_id = String::new();
        assert!(orphan.validate().is_err());

        let mut timeless = event(chain_tx("0xdead"));
        timeless.time = String::new();
        assert!(timeless.validate().is_err());
    }

    #[test]
    fn a_leg_without_a_contract_is_refused() {
        let mut swap = event(chain_tx("0xdead"));
        swap.legs = vec![CryptoLeg {
            direction: CryptoDirection::In,
            asset: CryptoAsset::Token(TokenId {
                chain: Chain::Ethereum,
                contract: String::new(),
            }),
            amount: kopek_base::Amount::parse("1").unwrap(),
            counterparty: None,
        }];
        assert!(swap.validate().is_err());
    }

    #[test]
    fn a_whole_document_is_checked_record_by_record() {
        let mut doc = VaultDoc::default();
        assert!(validate_section(&doc).is_ok());
        doc.crypto_events.push(event(chain_tx("")));
        assert!(validate_section(&doc).is_err());
    }
}
