//! «Крипта» of the personal taxes (receipt-tax-cashback M5, D19): the year's realised gain as the rows it is made of,
//! the split per asset and the method named. Pure and computed, never stored; the amounts are in the tax currency at
//! the trade's date. The method is the user's setting (`PersonalTaxes.crypto_method`, owner decision 2026-12-02:
//! FIFO or average cost): the rows come ready from the cost basis, this names it.

use std::collections::BTreeMap;

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::CryptoMethod;
use kopek_money::investor_scale::{ScaleTax, scale_tax};

/// One closing trade, in the tax currency. `cost_known` is `false` when the position had no known cost: with no
/// documented expense the whole proceeds are the gain.
#[derive(Debug, Clone, PartialEq)]
pub struct ClosedTrade {
    pub date: NaiveDate,
    pub store: String,
    pub asset: String,
    pub quantity: Amount,
    pub proceeds: Amount,
    pub cost: Amount,
    pub fee: Amount,
    pub cost_known: bool,
}

impl ClosedTrade {
    /// `proceeds − cost − fee`; the whole proceeds while the cost is unknown (no documented expense).
    pub fn gain(&self) -> Amount {
        if self.cost_known {
            self.proceeds - self.cost - self.fee
        } else {
            self.proceeds
        }
    }
}

/// One line of the year's table: a trade with its parts.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoTradeRow {
    /// `YYYY-MM-DD`.
    pub date: String,
    pub store: String,
    pub asset: String,
    pub quantity: Amount,
    pub proceeds: Amount,
    pub cost: Amount,
    /// The sale's fee; it reduces the gain.
    pub fee: Amount,
    pub gain: Amount,
    /// `false`: the cost of the sold units is unknown, the whole proceeds are the gain (shown as «стоимость неизвестна»).
    pub cost_known: bool,
}

/// The rows of one asset summed.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoAssetGain {
    pub asset: String,
    pub trades: u32,
    pub proceeds: Amount,
    pub cost: Amount,
    pub fee: Amount,
    pub gain: Amount,
}

/// «Крипта»: the year's realised gain and its tax by the п.6 ст.210 scale (13 % up to 2 400 000 ₽ of the year's п.6
/// bases, 15 % above; the bases the app knows are counted first, crypto last).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoGain {
    pub trades: u32,
    /// The sum of the profitable trades.
    pub profit: Amount,
    /// The sum of the losing trades, ≤ 0.
    pub loss: Amount,
    /// `profit + loss`: the 3-НДФЛ line data; the sum of the rows' gains.
    pub gain: Amount,
    /// The other п.6 bases of the year taken before the crypto gain (the taxable deposit interest).
    #[serde(default)]
    pub earlier_base: Amount,
    /// The crypto gain's parts at 13 % and 15 % and the tax of each.
    #[serde(default)]
    pub scale: ScaleTax,
    /// An estimate: `scale.tax_low + scale.tax_high`, of `max(gain, 0)`.
    #[serde(default)]
    pub tax: Amount,
    /// The trades of the year by date.
    #[serde(default)]
    pub rows: Vec<CryptoTradeRow>,
    /// The rows per asset, by asset name.
    #[serde(default)]
    pub by_asset: Vec<CryptoAssetGain>,
    /// How many rows have an unknown cost.
    #[serde(default)]
    pub unknown_cost: u32,
    /// How many operations of the year had a leg with no rate at its day (valued at zero, listed as unknown cost).
    #[serde(default)]
    pub no_rate: u32,
    /// [`CryptoMethod::key`]: the method the rows were made by.
    #[serde(default)]
    pub method: String,
}

fn row_of(trade: &ClosedTrade) -> CryptoTradeRow {
    let (proceeds, cost, fee) = (
        trade.proceeds.round(2),
        trade.cost.round(2),
        trade.fee.round(2),
    );
    let rounded = ClosedTrade {
        proceeds,
        cost,
        fee,
        ..trade.clone()
    };
    CryptoTradeRow {
        date: trade.date.format("%Y-%m-%d").to_string(),
        store: trade.store.clone(),
        asset: trade.asset.clone(),
        quantity: trade.quantity,
        proceeds,
        cost,
        fee,
        gain: rounded.gain(),
        cost_known: trade.cost_known,
    }
}

fn by_asset(rows: &[CryptoTradeRow]) -> Vec<CryptoAssetGain> {
    let mut sums: BTreeMap<&str, CryptoAssetGain> = BTreeMap::new();
    for row in rows {
        let sum = sums.entry(row.asset.as_str()).or_insert(CryptoAssetGain {
            asset: row.asset.clone(),
            trades: 0,
            proceeds: Amount::ZERO,
            cost: Amount::ZERO,
            fee: Amount::ZERO,
            gain: Amount::ZERO,
        });
        sum.trades += 1;
        sum.proceeds += row.proceeds;
        sum.cost += row.cost;
        sum.fee += row.fee;
        sum.gain += row.gain;
    }
    sums.into_values().collect()
}

/// The year's summary of `trades`; the tax follows the п.6 scale after `earlier_base` of the year's other п.6 bases.
pub fn crypto_gain(
    trades: &[ClosedTrade],
    year: i32,
    earlier_base: Amount,
    method: CryptoMethod,
) -> CryptoGain {
    let mut of_year: Vec<&ClosedTrade> = trades
        .iter()
        .filter(|trade| trade.date.year() == year)
        .collect();
    of_year.sort_by(|left, right| {
        (left.date, &left.asset, &left.store).cmp(&(right.date, &right.asset, &right.store))
    });
    let rows: Vec<CryptoTradeRow> = of_year.into_iter().map(row_of).collect();
    let sum_of = |chosen: &dyn Fn(Amount) -> bool| {
        rows.iter()
            .map(|row| row.gain)
            .filter(|gain| chosen(*gain))
            .fold(Amount::ZERO, |sum, gain| sum + gain)
    };
    let profit = sum_of(&|gain| gain.is_positive());
    let loss = sum_of(&|gain| gain.is_negative());
    let gain = profit + loss;
    let scale = scale_tax(earlier_base, gain);
    CryptoGain {
        trades: rows.len() as u32,
        profit,
        loss,
        gain,
        earlier_base,
        tax: scale.total(),
        scale,
        unknown_cost: rows.iter().filter(|row| !row.cost_known).count() as u32,
        no_rate: 0,
        by_asset: by_asset(&rows),
        rows,
        method: method.key().into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn trade(date: &str, asset: &str, proceeds: &str, cost: &str, fee: &str) -> ClosedTrade {
        ClosedTrade {
            date: day(date),
            store: "Bybit".into(),
            asset: asset.into(),
            quantity: amount("1"),
            proceeds: amount(proceeds),
            cost: amount(cost),
            fee: amount(fee),
            cost_known: true,
        }
    }

    #[test]
    fn personal_tax_crypto_is_taxed_at_13_percent_up_to_the_threshold() {
        let trades = [
            trade("2026-03-01", "BTC", "116000", "100000", "0"),
            trade("2026-05-01", "ETH", "8600", "10000", "0"),
            trade("2025-05-01", "BTC", "9999", "0", "0"),
        ];
        let summary = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::Fifo);
        assert_eq!((summary.trades, summary.gain), (2, amount("14600")));
        assert_eq!(summary.tax, amount("1898"), "board: 14 600 ₽ → ≈ 1 898 ₽");
    }

    #[test]
    fn personal_tax_crypto_tax_rounds_half_up_to_whole_roubles() {
        let trades = [trade("2026-03-01", "BTC", "114650", "100000", "0")];
        let summary = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::Fifo);
        assert_eq!(
            summary.tax,
            amount("1905"),
            "13 % of 14 650 is 1 904.50, п.6 ст.52 rounds 50 kopecks up"
        );
    }

    #[test]
    fn personal_tax_crypto_gain_of_two_million_costs_260000() {
        let trades = [trade("2026-03-01", "BTC", "2000000", "0", "0")];
        let summary = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::Fifo);
        assert_eq!(summary.tax, amount("260000"));
        assert_eq!(summary.scale.base_high, Amount::ZERO);
    }

    #[test]
    fn personal_tax_crypto_gain_of_three_million_is_13_then_15_percent() {
        let trades = [trade("2026-03-01", "BTC", "3000000", "0", "0")];
        let summary = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::Fifo);
        assert_eq!(
            (summary.scale.tax_low, summary.scale.tax_high, summary.tax),
            (amount("312000"), amount("90000"), amount("402000"))
        );
    }

    #[test]
    fn personal_tax_crypto_shares_the_threshold_with_one_million_of_deposit_interest() {
        let trades = [trade("2026-03-01", "BTC", "2000000", "0", "0")];
        let summary = crypto_gain(&trades, 2026, amount("1000000"), CryptoMethod::Fifo);
        assert_eq!(
            (summary.scale.base_low, summary.scale.base_high),
            (amount("1400000"), amount("600000"))
        );
        assert_eq!(summary.tax, amount("272000"));
    }

    #[test]
    fn personal_tax_crypto_loss_is_not_taxed_and_nets_only_inside_crypto() {
        let trades = [
            trade("2026-03-01", "BTC", "100000", "300000", "0"),
            trade("2026-04-01", "ETH", "250000", "100000", "0"),
        ];
        let summary = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::Fifo);
        assert_eq!(
            (summary.gain, summary.tax),
            (amount("-50000"), Amount::ZERO)
        );
    }

    #[test]
    fn personal_tax_rows_sum_to_the_gain_and_the_fee_reduces_it() {
        let trades = [
            trade("2026-05-01", "ETH", "8600", "10000", "0"),
            trade("2026-03-01", "BTC", "116000", "100000", "400"),
            trade("2026-03-01", "BTC", "1000", "900", "0.005"),
        ];
        let summary = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::Fifo);
        let gains: Vec<Amount> = summary.rows.iter().map(|row| row.gain).collect();
        assert_eq!(
            gains,
            [amount("15600"), amount("100"), amount("-1400")],
            "by date, the fee taken off, a loss row"
        );
        assert_eq!(summary.rows[0].date, "2026-03-01");
        assert_eq!(
            gains.iter().fold(Amount::ZERO, |sum, one| sum + *one),
            summary.gain
        );
        assert_eq!(
            (summary.profit, summary.loss),
            (amount("15700"), amount("-1400"))
        );
        assert_eq!(summary.method, "fifo");
        let average = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::AverageCost);
        assert_eq!(average.method, "average_cost");
    }

    #[test]
    fn personal_tax_rows_split_per_asset() {
        let trades = [
            trade("2026-03-01", "BTC", "116000", "100000", "400"),
            trade("2026-04-01", "BTC", "50", "40", "1"),
            trade("2026-05-01", "ETH", "8600", "10000", "0"),
        ];
        let summary = crypto_gain(&trades, 2026, Amount::ZERO, CryptoMethod::Fifo);
        let split: Vec<(&str, u32, Amount)> = summary
            .by_asset
            .iter()
            .map(|asset| (asset.asset.as_str(), asset.trades, asset.gain))
            .collect();
        assert_eq!(
            split,
            [("BTC", 2, amount("15609")), ("ETH", 1, amount("-1400"))]
        );
        let total = summary
            .by_asset
            .iter()
            .fold(Amount::ZERO, |sum, asset| sum + asset.gain);
        assert_eq!(total, summary.gain);
    }

    #[test]
    fn personal_tax_sale_with_unknown_cost_is_taxed_on_the_whole_proceeds() {
        let mut unknown = trade("2026-06-01", "SOL", "500000", "0", "2");
        unknown.cost_known = false;
        let summary = crypto_gain(&[unknown], 2026, Amount::ZERO, CryptoMethod::Fifo);
        assert_eq!((summary.trades, summary.unknown_cost), (1, 1));
        assert_eq!(summary.rows[0].gain, amount("500000"));
        assert!(!summary.rows[0].cost_known);
        assert_eq!(
            (summary.gain, summary.scale.base_low, summary.tax),
            (amount("500000"), amount("500000"), amount("65000"))
        );
    }
}
