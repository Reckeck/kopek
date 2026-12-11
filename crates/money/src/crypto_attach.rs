//! The purchase an operation of the crypto module is, after the user's say (card-fx D18). A card purchase comes from
//! the source; any other outgoing move of the module becomes one when the user attaches a price, a currency and a
//! shop (`CryptoOverride::attached`). On a purchase the source described, the user's price, currency and shop win and
//! every other fact stays the source's. One home of the rule: spending (`crypto_purchases`), the rates the purchases
//! need (`rates`) and the screens' rows all read it from here.

use std::collections::{HashMap, HashSet};

use kopek_model::{
    AttachedPurchase, CryptoDirection, CryptoOverride, CryptoPurchase, CryptoTx, CryptoTxKind,
    PurchaseState, VaultDoc, is_adjustment_id, normalize_address,
};

/// The purchase of an event as it stands, and where its price and shop come from.
#[derive(Debug, Clone, PartialEq)]
pub struct EffectivePurchase {
    pub purchase: CryptoPurchase,
    /// The price and its currency are the user's.
    pub price_from_user: bool,
    /// The shop is the user's.
    pub shop_from_user: bool,
}

/// The corrections and the user's own addresses of one vault, read once, so asking about many events scans nothing.
pub struct PurchaseLens<'doc> {
    corrections: HashMap<&'doc str, &'doc CryptoOverride>,
    own: HashSet<String>,
}

impl<'doc> PurchaseLens<'doc> {
    pub fn new(doc: &'doc VaultDoc) -> Self {
        let mut corrections: HashMap<&str, &CryptoOverride> = HashMap::new();
        for correction in &doc.crypto_overrides {
            corrections
                .entry(correction.event_id.as_str())
                .and_modify(|have| {
                    if (&correction.updated_at, &correction.id) > (&have.updated_at, &have.id) {
                        *have = correction;
                    }
                })
                .or_insert(correction);
        }
        let own = doc
            .crypto_accounts
            .iter()
            .map(|account| normalize_address(account.chain, &account.address))
            .collect();
        Self { corrections, own }
    }

    /// The correction that stands for an event: the latest one.
    pub fn correction(&self, event_id: &str) -> Option<&'doc CryptoOverride> {
        self.corrections.get(event_id).copied()
    }

    /// Whether the event only sends coins out and not to the user's own accounts, and is a plain transfer: the
    /// moves a purchase can be attached to.
    pub fn is_outgoing_move(&self, event: &CryptoTx) -> bool {
        let kind = self
            .correction(&event.id)
            .and_then(|fix| fix.kind)
            .unwrap_or(event.kind);
        kind == CryptoTxKind::Transfer
            && !is_adjustment_id(&event.id)
            && !event.legs.is_empty()
            && event
                .legs
                .iter()
                .all(|leg| leg.direction == CryptoDirection::Out)
            && !self.goes_to_own(event)
    }

    fn goes_to_own(&self, event: &CryptoTx) -> bool {
        let is_own = |address: &str| {
            !address.trim().is_empty()
                && self.own.contains(&normalize_address(event.chain, address))
        };
        is_own(&event.to)
            || event
                .legs
                .iter()
                .any(|leg| leg.counterparty.as_deref().is_some_and(is_own))
    }

    /// Whether a purchase can be attached to the event (or the one the source described changed).
    pub fn can_attach(&self, event: &CryptoTx) -> bool {
        event.purchase.is_some() || self.is_outgoing_move(event)
    }

    /// The purchase the event is: the source's, the user's laid over it, or the user's alone on an outgoing move.
    pub fn purchase_of(&self, event: &CryptoTx) -> Option<EffectivePurchase> {
        let attached = self
            .correction(&event.id)
            .and_then(|fix| fix.attached.as_ref());
        match (event.purchase.as_ref(), attached) {
            (Some(source), None) => Some(EffectivePurchase {
                purchase: source.clone(),
                price_from_user: false,
                shop_from_user: false,
            }),
            (Some(source), Some(user)) => Some(laid_over(source.clone(), user)),
            (None, Some(user)) if self.is_outgoing_move(event) => {
                Some(laid_over(bare_purchase(), user))
            }
            (None, _) => None,
        }
    }
}

fn bare_purchase() -> CryptoPurchase {
    CryptoPurchase {
        price: None,
        price_currency: None,
        network_amount: None,
        fee: None,
        charged: None,
        charged_currency: None,
        shop: None,
        country: None,
        city: None,
        mcc: None,
        points: None,
        state: PurchaseState::Cleared,
    }
}

fn laid_over(mut purchase: CryptoPurchase, user: &AttachedPurchase) -> EffectivePurchase {
    purchase.price = Some(user.price);
    purchase.price_currency = Some(user.price_currency.clone());
    let shop_from_user = user.shop.is_some();
    if shop_from_user {
        purchase.shop.clone_from(&user.shop);
    }
    EffectivePurchase {
        purchase,
        price_from_user: true,
        shop_from_user,
    }
}
