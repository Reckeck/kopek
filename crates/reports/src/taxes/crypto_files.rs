//! The crypto rows of the personal pack (receipt-tax-cashback M5, D19): one table for the CSV and the XLSX sheet.
//! The app writes the files; this makes the lines.

use kopek_base::Amount;

use super::crypto::CryptoGain;
use crate::overview::csv_text;

fn money(amount: Amount) -> String {
    amount.round(2).into_inner().to_string()
}

/// The method in the user's words; a key this version does not know is written as it is.
fn method_name(key: &str, ru: bool) -> &str {
    match (key, ru) {
        ("fifo", _) => "FIFO",
        ("average_cost", true) => "средняя стоимость",
        ("average_cost", false) => "average cost",
        _ => key,
    }
}

/// Header, one line per trade, then the total and the method line.
pub fn crypto_table(gain: &CryptoGain, currency: &str, ru: bool) -> Vec<Vec<String>> {
    let names: [&str; 9] = if ru {
        [
            "Дата",
            "Счёт",
            "Актив",
            "Количество",
            "Выручка",
            "Стоимость",
            "Комиссия",
            "Результат",
            "Стоимость известна",
        ]
    } else {
        [
            "Date",
            "Account",
            "Asset",
            "Quantity",
            "Proceeds",
            "Cost",
            "Fee",
            "Gain",
            "Cost known",
        ]
    };
    let mut lines = vec![names.iter().map(|name| (*name).to_string()).collect()];
    for row in &gain.rows {
        lines.push(vec![
            row.date.clone(),
            row.store.clone(),
            row.asset.clone(),
            row.quantity.into_inner().to_string(),
            money(row.proceeds),
            money(row.cost),
            money(row.fee),
            money(row.gain),
            if row.cost_known { "1" } else { "0" }.into(),
        ]);
    }
    lines.push(vec![
        if ru { "Итого" } else { "Total" }.into(),
        currency.to_uppercase(),
        String::new(),
        String::new(),
        String::new(),
        String::new(),
        String::new(),
        money(gain.gain),
        String::new(),
    ]);
    lines.push(vec![
        if ru { "Метод" } else { "Method" }.into(),
        method_name(&gain.method, ru).into(),
    ]);
    lines
}

pub fn crypto_csv(gain: &CryptoGain, currency: &str, ru: bool) -> String {
    csv_text(crypto_table(gain, currency, ru))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::taxes::crypto::{ClosedTrade, crypto_gain};
    use chrono::NaiveDate;
    use kopek_model::CryptoMethod;

    #[test]
    fn export_crypto_csv_has_the_rows_the_total_and_the_method() {
        let trade = ClosedTrade {
            date: NaiveDate::from_ymd_opt(2026, 3, 1).unwrap(),
            store: "Bybit".into(),
            asset: "BTC".into(),
            quantity: Amount::parse("0.5").unwrap(),
            proceeds: Amount::from(1000),
            cost: Amount::from(800),
            fee: Amount::from(5),
            cost_known: true,
        };
        let summary = crypto_gain(&[trade], 2026, Amount::ZERO, CryptoMethod::AverageCost);
        let csv = crypto_csv(&summary, "rub", false);
        let lines: Vec<&str> = csv.trim_start_matches('\u{feff}').lines().collect();
        assert_eq!(
            lines[0],
            "Date;Account;Asset;Quantity;Proceeds;Cost;Fee;Gain;Cost known"
        );
        assert_eq!(lines[1], "2026-03-01;Bybit;BTC;0.5;1000;800;5;195;1");
        assert!(lines[2].starts_with("Total;RUB"));
        assert!(lines[2].contains(";195;"));
        assert_eq!(lines[3], "Method;average cost");
        let fifo = crypto_csv(
            &crypto_gain(&[], 2026, Amount::ZERO, CryptoMethod::Fifo),
            "rub",
            true,
        );
        assert!(fifo.trim_end().ends_with("Метод;FIFO"));
    }
}
