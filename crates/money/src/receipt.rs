//! The receipt amount (receipt-tax-cashback, D3/D4): the one rule that says when a payment counts what the receipt
//! names instead of what left the account, and the effective rate of the card against the market of that day.
//! Pure: the receipt is an annotation, balances, holdings and realized PnL never read it.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_base::time::secs_or_now;
use kopek_model::Transaction;

use crate::rates::RateBook;

const PERCENT: u32 = 100;
/// A cross rate goes through USD and drags decimal noise; a rate is read to this many places.
const RATE_PLACES: u32 = 8;

/// What a payment counts for a budget or report in `report_currency` when it carries a receipt in that currency;
/// `None` otherwise (the payment converts what left the account, as always). Only the principal leg uses it, the
/// fee legs convert as before.
pub fn receipt_override(tx: &Transaction, report_currency: &str) -> Option<Amount> {
    if !matches!(tx, Transaction::Payment(_)) {
        return None;
    }
    let receipt = tx.meta().receipt.as_ref()?;
    receipt
        .currency
        .trim()
        .eq_ignore_ascii_case(report_currency.trim())
        .then_some(receipt.amount)
}

/// The rule of a receipt amount (V16): on a payment only, positive, in a currency other than the paid asset.
pub fn check_receipt(tx: &Transaction) -> Result<()> {
    let Some(receipt) = tx.meta().receipt.as_ref() else {
        return Ok(());
    };
    let Transaction::Payment(payment) = tx else {
        return Err(Error::InvalidInput(
            "the receipt amount is for a payment only".into(),
        ));
    };
    if !receipt.amount.is_positive() {
        return Err(Error::InvalidInput(
            "the receipt amount must be positive".into(),
        ));
    }
    let currency = receipt.currency.trim();
    if currency.is_empty() {
        return Err(Error::InvalidInput(
            "choose the currency of the receipt".into(),
        ));
    }
    if currency.eq_ignore_ascii_case(&payment.asset.symbol) {
        return Err(Error::InvalidInput(
            "the receipt is in the paid currency: leave the receipt amount empty".into(),
        ));
    }
    Ok(())
}

/// The card's rate and its gap to the market of the operation's day. Computed, never stored.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReceiptRate {
    /// Receipt currency per one unit of the paid asset.
    pub effective: Amount,
    /// The same pair at the market rate of that day; `None` without a rate (no guess).
    pub market: Option<Amount>,
    /// `(market - effective) / market` in percent; positive = the card is dearer than the market.
    pub spread_pct: Option<Amount>,
    /// What the gap cost, in the paid asset: `paid - receipt / market`.
    pub cost_in_paid: Option<Amount>,
}

/// The effective rate of a payment with a receipt; `None` for any other operation or a zero paid amount.
pub fn receipt_rate(book: &RateBook, tx: &Transaction) -> Option<ReceiptRate> {
    let Transaction::Payment(payment) = tx else {
        return None;
    };
    let receipt = payment.meta.receipt.as_ref()?;
    let effective = receipt.amount.checked_div(payment.amount)?;
    let secs = secs_or_now(&payment.meta.timestamp);
    let paid_code = payment.asset.symbol.to_lowercase();
    let market = book
        .convert(Amount::from(1), &paid_code, &receipt.currency, secs)
        .map(|rate| rate.round(RATE_PLACES))
        .filter(|rate| rate.is_positive());
    let spread_pct = market.and_then(|rate| {
        (rate - effective)
            .checked_mul(Amount::from(PERCENT))?
            .checked_div(rate)
    });
    let cost_in_paid = market.and_then(|rate| {
        payment
            .amount
            .checked_sub(receipt.amount.checked_div(rate)?)
    });
    Some(ReceiptRate {
        effective,
        market,
        spread_pct,
        cost_in_paid,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::{
        AssetRef, Chain, FxPoint, KindDetails, PaymentTx, PricePoint, PriceStamp, ReceiptAmount,
        TxMeta, VaultDoc,
    };

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn usdt() -> AssetRef {
        AssetRef::crypto("USDT", "Tether", Some("tether"), Chain::Ethereum)
    }

    fn payment(asset: AssetRef, paid: &str, receipt: Option<(&str, &str)>) -> Transaction {
        let mut meta = TxMeta::new("lunch");
        meta.timestamp = "2026-12-01T12:00:00Z".into();
        meta.receipt = receipt.map(|(raw, currency)| ReceiptAmount {
            amount: amount(raw),
            currency: currency.into(),
            estimated: false,
        });
        Transaction::Payment(PaymentTx {
            meta,
            store_id: "card".into(),
            asset,
            amount: amount(paid),
            fee: None,
            to: None,
            details: KindDetails::default(),
            price: PriceStamp::default(),
        })
    }

    fn book_with_thb(per_usd: &str) -> RateBook {
        let mut doc = VaultDoc::default();
        doc.fx_cache.push(FxPoint {
            currency: "thb".into(),
            per_usd: amount(per_usd),
            ts: "2026-12-01T00:00:00Z".into(),
            source: "test".into(),
        });
        doc.price_cache.push(PricePoint {
            asset_key: "coin:tether".into(),
            value_usd: amount("1"),
            ts: "2026-12-01T00:00:00Z".into(),
            source: "test".into(),
            change_24h_pct: None,
        });
        RateBook::build(&doc, Default::default())
    }

    #[test]
    fn receipt_override_counts_the_receipt_in_its_own_currency_only() {
        let tx = payment(usdt(), "36", Some(("1200", "thb")));
        assert_eq!(receipt_override(&tx, "THB"), Some(amount("1200")));
        assert_eq!(receipt_override(&tx, "thb"), Some(amount("1200")));
        assert_eq!(receipt_override(&tx, "USD"), None);
        assert_eq!(receipt_override(&tx, "RUB"), None);
        let plain = payment(usdt(), "36", None);
        assert_eq!(receipt_override(&plain, "THB"), None);
    }

    #[test]
    fn receipt_rate_of_a_crypto_card_against_the_market_of_the_day() {
        let tx = payment(usdt(), "36", Some(("1200", "thb")));
        let rate = receipt_rate(&book_with_thb("34"), &tx).unwrap();
        assert_eq!(rate.effective.round(4), amount("33.3333"));
        assert_eq!(rate.market, Some(amount("34")));
        assert_eq!(rate.spread_pct.unwrap().round(2), amount("1.96"));
        assert_eq!(rate.cost_in_paid.unwrap().round(2), amount("0.71"));
    }

    #[test]
    fn receipt_rate_of_a_fiat_card() {
        let tx = payment(
            AssetRef::fiat("USD", "US Dollar"),
            "36",
            Some(("1200", "thb")),
        );
        let rate = receipt_rate(&book_with_thb("34"), &tx).unwrap();
        assert_eq!(rate.market, Some(amount("34")));
        assert_eq!(rate.spread_pct.unwrap().round(2), amount("1.96"));
    }

    #[test]
    fn receipt_rate_without_a_market_rate_has_no_spread() {
        let tx = payment(usdt(), "36", Some(("1200", "thb")));
        let empty = RateBook::build(&VaultDoc::default(), Default::default());
        let rate = receipt_rate(&empty, &tx).unwrap();
        assert_eq!(rate.effective.round(4), amount("33.3333"));
        assert_eq!(rate.market, None);
        assert_eq!(rate.spread_pct, None);
        assert_eq!(rate.cost_in_paid, None);
    }

    #[test]
    fn check_receipt_refuses_a_non_payment_a_same_currency_and_a_non_positive_amount() {
        assert!(check_receipt(&payment(usdt(), "36", Some(("1200", "thb")))).is_ok());
        assert!(check_receipt(&payment(usdt(), "36", None)).is_ok());
        assert!(check_receipt(&payment(usdt(), "36", Some(("1200", "usdt")))).is_err());
        assert!(check_receipt(&payment(usdt(), "36", Some(("0", "thb")))).is_err());
        assert!(check_receipt(&payment(usdt(), "36", Some(("-5", "thb")))).is_err());
        assert!(check_receipt(&payment(usdt(), "36", Some(("5", " ")))).is_err());
        let mut income = kopek_testkit::builders::topup("card", "10");
        income.meta_mut().receipt = Some(ReceiptAmount {
            amount: amount("5"),
            currency: "thb".into(),
            estimated: false,
        });
        assert!(check_receipt(&income).is_err());
    }

    #[test]
    fn receipt_rate_is_none_without_a_receipt() {
        let tx = payment(usdt(), "36", None);
        assert_eq!(receipt_rate(&book_with_thb("34"), &tx), None);
    }
}
