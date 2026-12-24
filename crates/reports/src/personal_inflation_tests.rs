//! «Моя инфляция» (purchase-items W3) on hand-computed numbers. Every product here is bought twice unless said
//! otherwise, one piece a time, so it weighs 2; the asked month is November 2026, the zone Moscow.

use kopek_base::Amount;
use kopek_model::{
    InflationReading, InflationSource, Product, PurchaseItem, ReceiptAmount, VaultDoc,
};

use crate::budget_overview_tests::{money, payment};
use crate::personal_inflation::{
    PersonalInflation, PersonalInflationCurrency, PersonalInflationFigure, PersonalInflationReason,
    personal_inflation,
};

const ZONE: &str = "Europe/Moscow";
const ASKED: &str = "2026-11";

#[derive(Default)]
struct Shop(VaultDoc);

impl Shop {
    fn with(products: &[(&str, Option<&str>)]) -> Self {
        let mut shop = Shop::default();
        shop.0.products = products
            .iter()
            .map(|(id, unit)| Product {
                id: (*id).into(),
                name: id.to_uppercase(),
                unit: unit.map(Into::into),
                category_id: None,
                archived: false,
                created_at: String::new(),
            })
            .collect();
        shop
    }

    /// Three products without a unit: `aa`, `bb`, `cc`.
    fn three() -> Self {
        Self::with(&[("aa", None), ("bb", None), ("cc", None)])
    }

    fn line(&mut self, at: &str, currency: &str, item: PurchaseItem) -> &mut Self {
        let at = if at.len() == 7 {
            format!("{at}-10T09:00:00Z")
        } else {
            at.to_owned()
        };
        let mut tx = payment("bank", "1", &["groceries"], &at);
        tx.meta_mut().receipt = Some(ReceiptAmount {
            amount: item.price,
            currency: currency.into(),
            estimated: false,
        });
        tx.meta_mut().items = vec![item];
        self.0.transactions.push(tx);
        self
    }

    /// One line of `product` in RUB, `at` a month or a moment.
    fn buy(&mut self, at: &str, product: &str, price: &str, quantity: Option<&str>) -> &mut Self {
        self.line(at, "rub", item(product, price, quantity))
    }

    /// One piece in each of the months at its price.
    fn pieces(&mut self, product: &str, bought: &[(&str, &str)]) -> &mut Self {
        for (at, price) in bought {
            self.buy(at, product, price, None);
        }
        self
    }

    fn answer(&self) -> PersonalInflation {
        personal_inflation(&self.0, ASKED, ZONE).unwrap()
    }

    fn rub(&self) -> PersonalInflationCurrency {
        let answer = self.answer();
        assert_eq!(answer.currencies.len(), 1);
        answer.currencies.into_iter().next().unwrap()
    }

    fn figure(&self) -> PersonalInflationFigure {
        self.rub().figure.expect("a figure")
    }
}

fn item(product: &str, price: &str, quantity: Option<&str>) -> PurchaseItem {
    PurchaseItem {
        title: product.into(),
        price: money(price),
        quantity: quantity.map(money),
        product_id: Some(product.into()),
        discount: None,
    }
}

fn indexes(figure: &PersonalInflationFigure) -> Vec<(&str, Amount)> {
    figure
        .points
        .iter()
        .map(|point| (point.month.as_str(), point.index))
        .collect()
}

fn reasons(answer: &PersonalInflationCurrency) -> Vec<(&str, PersonalInflationReason, u32, bool)> {
    answer
        .left_out
        .iter()
        .map(|row| (row.product_id.as_str(), row.reason, row.lines, row.counted))
        .collect()
}

#[test]
fn a_price_that_falls_and_returns_gives_exactly_100() {
    let mut shop = Shop::with(&[("aa", None), ("bb", None), ("cc", Some("кг"))]);
    shop.pieces(
        "aa",
        &[("2026-01", "100"), ("2026-03", "70"), ("2026-05", "100")],
    )
    .pieces("bb", &[("2026-01", "50"), ("2026-05", "50")])
    .buy("2026-01", "cc", "33.33", Some("0.7"))
    .buy("2026-05", "cc", "33.33", Some("0.7"));
    let figure = shop.figure();
    // The basket: 3·100 + 2·50 + 66.66 = 466.66; in March 3·70 + 100 + 66.66 = 376.66.
    assert_eq!(
        indexes(&figure),
        [
            ("2026-01", money("100")),
            ("2026-02", money("90.3570")),
            ("2026-03", money("80.7140")),
            ("2026-04", money("90.3570")),
            ("2026-05", money("100")),
        ]
    );
    assert_eq!(figure.change_pct, Amount::ZERO);
    assert_eq!(figure.span_months, 4);
}

#[test]
fn a_product_bought_in_months_1_and_4_rises_in_a_straight_line_and_then_has_no_price() {
    let mut shop = Shop::three();
    shop.pieces("aa", &[("2026-01", "100"), ("2026-04", "130")])
        .pieces("bb", &[("2026-01", "100"), ("2026-04", "100")])
        .pieces("cc", &[("2026-01", "100"), ("2026-04", "100")]);
    let figure = shop.figure();
    // 600, 2·110 + 400, 2·120 + 400, 2·130 + 400; nothing is carried on to November.
    assert_eq!(
        indexes(&figure),
        [
            ("2026-01", money("100")),
            ("2026-02", money("103.3333")),
            ("2026-03", money("106.6667")),
            ("2026-04", money("110")),
        ]
    );
    assert_eq!(
        (figure.first_month.as_str(), figure.last_month.as_str()),
        ("2026-01", "2026-04")
    );
    assert_eq!(figure.products[0].product_id, "aa");
    assert_eq!(figure.products[0].contribution, money("10"));
    assert_eq!(figure.products[0].change_pct, money("30"));
}

#[test]
fn products_enter_and_leave_and_each_link_compares_only_the_shared_ones() {
    let mut shop = Shop::with(&[("aa", None), ("bb", None), ("cc", None), ("dd", None)]);
    shop.pieces("aa", &[("2026-01", "100"), ("2026-04", "130")])
        .pieces("bb", &[("2026-01", "100"), ("2026-04", "100")])
        .pieces("cc", &[("2026-01", "100"), ("2026-03", "100")])
        .pieces("dd", &[("2026-02", "100"), ("2026-04", "120")]);
    let figure = shop.figure();
    // 620/600, then 860/820 with dd, then 700/660 without cc.
    assert_eq!(
        indexes(&figure),
        [
            ("2026-01", money("100")),
            ("2026-02", money("103.3333")),
            ("2026-03", money("108.3740")),
            ("2026-04", money("114.9421")),
        ]
    );
    assert!(!figure.same_products);
    assert_eq!(figure.products_counted, 4);
    let dd = figure
        .products
        .iter()
        .find(|row| row.product_id == "dd")
        .unwrap();
    assert_eq!(
        (dd.first_month.as_str(), dd.first_price, dd.last_price),
        ("2026-02", money("100"), money("120"))
    );
}

#[test]
fn a_smaller_pack_at_the_same_price_is_a_rise() {
    let mut shop = Shop::with(&[("bar", Some("г")), ("bb", None), ("cc", None)]);
    shop.buy("2026-01", "bar", "100", Some("100"))
        .buy("2026-02", "bar", "100", Some("90"))
        .pieces("bb", &[("2026-01", "95"), ("2026-02", "95")])
        .pieces("cc", &[("2026-01", "95"), ("2026-02", "95")]);
    let figure = shop.figure();
    // 190 g at 1 a gram, then at 1.1111: 11.1111 more on 570.
    assert_eq!(figure.change_pct, money("3.7037"));
    let bar = &figure.products[0];
    assert_eq!(bar.change_pct, money("11.1111"));
    assert_eq!(
        (bar.first_price, bar.last_price),
        (money("1"), money("1.1111"))
    );
}

#[test]
fn a_missing_quantity_is_one_piece_but_unknown_for_a_weight() {
    let mut shop = Shop::with(&[
        ("aa", None),
        ("bb", Some("Шт")),
        ("cc", Some("piece")),
        ("dd", Some("кг")),
        ("ee", Some("кг")),
    ]);
    shop.pieces("aa", &[("2026-01", "100"), ("2026-02", "100")])
        .pieces("bb", &[("2026-01", "100"), ("2026-02", "100")])
        .pieces("cc", &[("2026-01", "100"), ("2026-02", "100")])
        .pieces("dd", &[("2026-01", "80"), ("2026-02", "300")])
        .buy("2026-01", "ee", "50", Some("1"))
        .buy("2026-02", "ee", "50", Some("1"))
        .buy("2026-02", "ee", "900", None);
    let answer = shop.rub();
    assert_eq!(
        reasons(&answer),
        [
            ("dd", PersonalInflationReason::NoQuantity, 2, false),
            ("ee", PersonalInflationReason::NoQuantity, 1, true),
        ]
    );
    let figure = answer.figure.unwrap();
    assert_eq!(figure.change_pct, Amount::ZERO);
    assert_eq!(figure.products_counted, 4);
    // 700 of 1980: neither the 380 of dd nor the 900 of ee is priced.
    assert_eq!(figure.covered_pct, money("35.3535"));
}

#[test]
fn a_sale_among_several_purchases_does_not_swing_the_month() {
    let mut shop = Shop::three();
    shop.pieces(
        "aa",
        &[
            ("2026-01", "100"),
            ("2026-02", "100"),
            ("2026-02", "40"),
            ("2026-02", "102"),
        ],
    )
    .pieces(
        "bb",
        &[("2026-01", "100"), ("2026-02", "100"), ("2026-02", "120")],
    )
    .pieces("cc", &[("2026-01", "100"), ("2026-02", "100")]);
    // aa stays at its median 100; bb takes the middle of two, 110, and weighs 3 of 4 + 3 + 2.
    let figure = shop.figure();
    assert_eq!(figure.change_pct, money("3.3333"));
    assert_eq!(figure.products[0].product_id, "bb");
    assert_eq!(figure.products[0].last_price, money("110"));
}

#[test]
fn under_three_products_there_is_no_figure_but_how_many_are_ready() {
    let mut shop = Shop::three();
    shop.pieces("aa", &[("2026-01", "100"), ("2026-02", "150")])
        .pieces("bb", &[("2026-01", "100"), ("2026-02", "100")])
        .pieces("cc", &[("2026-02", "100")]);
    assert_eq!(shop.answer().products_needed, 3);
    let answer = shop.rub();
    assert_eq!(answer.figure, None);
    assert_eq!(answer.products_ready, 2);
    assert!(reasons(&answer).contains(&("cc", PersonalInflationReason::OneMonth, 1, false)));
}

#[test]
fn a_broken_chain_uses_the_latest_run() {
    let mut shop = Shop::with(&[("aa", None), ("bb", None), ("cc", None), ("dd", None)]);
    shop.pieces("aa", &[("2026-01", "100"), ("2026-08", "100")])
        .pieces("bb", &[("2026-01", "100"), ("2026-08", "100")])
        .pieces("cc", &[("2026-01", "100"), ("2026-03", "300")])
        .pieces("dd", &[("2026-06", "100"), ("2026-08", "110")]);
    let answer = shop.rub();
    assert_eq!(
        reasons(&answer),
        [("cc", PersonalInflationReason::OutsideRun, 2, false)]
    );
    let figure = answer.figure.unwrap();
    assert_eq!(
        (
            figure.first_month.as_str(),
            figure.last_month.as_str(),
            figure.span_months
        ),
        ("2026-06", "2026-08", 2)
    );
    assert_eq!(figure.points[0].index, money("100"));
    assert_eq!(figure.change_pct, money("3.3333"));
}

#[test]
fn a_fivefold_jump_either_way_is_left_out_and_named() {
    let mut shop = Shop::with(&[
        ("aa", None),
        ("bb", None),
        ("cc", None),
        ("up", None),
        ("down", None),
    ]);
    shop.pieces("aa", &[("2026-01", "100"), ("2026-02", "499")])
        .pieces("bb", &[("2026-01", "100"), ("2026-02", "100")])
        .pieces("cc", &[("2026-01", "100"), ("2026-02", "100")])
        .pieces("up", &[("2026-01", "100"), ("2026-02", "500")])
        .pieces("down", &[("2026-01", "100"), ("2026-02", "20")]);
    let answer = shop.rub();
    assert_eq!(
        reasons(&answer),
        [
            ("down", PersonalInflationReason::Suspect, 2, false),
            ("up", PersonalInflationReason::Suspect, 2, false),
        ]
    );
    assert_eq!(answer.figure.unwrap().change_pct, money("133"));
}

#[test]
fn two_currencies_are_two_answers() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "110")]);
        shop.line("2026-01", "THB", item(product, "10", None));
        shop.line("2026-02", "THB", item(product, "9", None));
    }
    shop.pieces("aa", &[("2026-02", "110")]);
    let answer = shop.answer();
    let read: Vec<_> = answer
        .currencies
        .iter()
        .map(|entry| {
            (
                entry.currency.as_str(),
                entry.figure.as_ref().unwrap().change_pct,
            )
        })
        .collect();
    assert_eq!(read, [("rub", money("10")), ("thb", money("-10"))]);
}

#[test]
fn a_purchase_near_midnight_counts_in_the_users_month() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc"] {
        shop.pieces(
            product,
            &[
                ("2026-01", "100"),
                // 00:30 on 1 April in Moscow; 00:30 on 1 December, past the asked month.
                ("2026-03-31T21:30:00Z", "130"),
                ("2026-11-30T21:30:00Z", "900"),
            ],
        );
    }
    assert_eq!(shop.figure().last_month, "2026-04");
    assert_eq!(shop.figure().change_pct, money("30"));
    let in_utc = personal_inflation(&shop.0, "2026-10", "UTC").unwrap();
    let figure = in_utc.currencies[0].figure.as_ref().unwrap();
    assert_eq!(figure.last_month, "2026-03");
}

#[test]
fn contributions_add_up_to_the_change_over_one_set() {
    let mut shop = Shop::three();
    shop.pieces("aa", &[("2026-01", "100"), ("2026-04", "120")])
        .pieces("bb", &[("2026-01", "50"), ("2026-04", "40")])
        .pieces("cc", &[("2026-01", "50"), ("2026-04", "70")]);
    let figure = shop.figure();
    assert!(figure.same_products);
    // The basket costs 400; +40, −20 and +40.
    let parts: Vec<_> = figure
        .products
        .iter()
        .map(|row| (row.product_id.as_str(), row.contribution))
        .collect();
    assert_eq!(
        parts,
        [
            ("aa", money("10")),
            ("cc", money("10")),
            ("bb", money("-5"))
        ]
    );
    assert_eq!(figure.change_pct, money("15"));
}

#[test]
fn a_purchase_before_the_window_gives_the_start_of_a_line_but_no_weight() {
    let mut shop = Shop::three();
    shop.pieces("aa", &[("2025-08", "100"), ("2025-12", "140")])
        .pieces("bb", &[("2025-08", "100"), ("2025-12", "100")])
        .pieces("cc", &[("2025-08", "100"), ("2025-12", "100")]);
    let figure = shop.figure();
    // One of each in the window: 130 + 200 in November 2025, 340 in December.
    assert_eq!(figure.first_month, "2025-11");
    assert_eq!(figure.products[0].first_price, money("130"));
    assert_eq!(figure.change_pct, money("3.0303"));
}

#[test]
fn a_line_is_not_drawn_across_more_than_12_months() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc"] {
        shop.pieces(product, &[("2025-08", "100"), ("2026-09", "400")]);
    }
    let answer = shop.rub();
    assert_eq!(answer.figure, None);
    assert_eq!(answer.products_ready, 0);
    assert_eq!(answer.left_out[0].reason, PersonalInflationReason::OneMonth);
}

#[test]
fn the_spending_covered_counts_free_titles_but_not_bare_price_tags() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "100")]);
    }
    let free = |title: &str, price: &str| PurchaseItem {
        title: title.into(),
        price: money(price),
        quantity: None,
        product_id: None,
        discount: None,
    };
    shop.line("2026-02", "rub", free("Cheese", "200"))
        .line("2026-02", "rub", free(" ", "5000"));
    assert_eq!(shop.figure().covered_pct, money("75"));
}

#[test]
fn the_official_reading_is_the_latest_up_to_the_end_of_the_run() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-04", "100")]);
    }
    assert_eq!(shop.rub().official, None);
    let reading = |month: &str, percent: &str| InflationReading {
        currency: "rub".into(),
        month: month.into(),
        yoy_pct: money(percent),
        source: InflationSource::Cbr,
    };
    shop.0.inflation_points = vec![
        reading("2026-05", "9"),
        reading("2026-03", "8"),
        reading("2026-02", "7"),
    ];
    assert_eq!(shop.rub().official, Some(reading("2026-03", "8")));
}

#[test]
fn an_archived_product_still_counts() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "100")]);
    }
    shop.0.products[0].archived = true;
    let figure = shop.figure();
    assert_eq!(figure.products_counted, 3);
    assert!(figure.products[0].archived);
}

#[test]
fn an_empty_directory_has_no_currency_and_a_bad_month_is_refused() {
    let answer = Shop::default().answer();
    assert_eq!(
        (answer.month.as_str(), answer.window_start.as_str()),
        ("2026-11", "2025-11")
    );
    assert!(answer.currencies.is_empty());
    assert!(personal_inflation(&VaultDoc::default(), "November", ZONE).is_err());
}

#[test]
fn a_line_whose_product_is_gone_is_a_free_title() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc", "gone"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "100")]);
    }
    let answer = shop.rub();
    assert!(answer.left_out.is_empty());
    let figure = answer.figure.unwrap();
    assert_eq!(figure.products_counted, 3);
    assert_eq!(figure.covered_pct, money("75"));
}

/// `bb` and `cc` at 100 in both months: the basket is 400 without `aa`, sold by the kilogram.
fn with_a_weight(january: &[(&str, &str)], february: &str) -> Shop {
    let mut shop = Shop::with(&[("aa", Some("kg")), ("bb", None), ("cc", None)]);
    for product in ["bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "100")]);
    }
    for (price, quantity) in january {
        shop.buy("2026-01", "aa", price, Some(quantity));
    }
    shop.buy("2026-02", "aa", february, Some("1"));
    shop
}

#[test]
fn grams_typed_as_kilograms_leave_the_product_out_when_they_may_be_the_right_ones() {
    // One line of three is more than a quarter. Counted, it gave 902 kg and +98.9237 %.
    let answer = with_a_weight(&[("100", "1"), ("90", "900")], "100").rub();
    assert_eq!(
        reasons(&answer),
        [
            ("aa", PersonalInflationReason::Suspect, 3, false),
            ("bb", PersonalInflationReason::OutsideRun, 2, false),
            ("cc", PersonalInflationReason::OutsideRun, 2, false),
        ]
    );
    assert_eq!(answer.figure, None);
}

#[test]
fn one_wrong_line_of_four_is_left_out_with_its_quantity_and_its_spending() {
    // Counted, it gave 903 kg and +9.9559 %. Without it 3 kg: 3·100 + 400 = 700 and 3·110 + 400 = 730.
    let answer = with_a_weight(&[("100", "1"), ("100", "1"), ("90", "900")], "110").rub();
    assert_eq!(
        reasons(&answer),
        [("aa", PersonalInflationReason::Suspect, 1, true)]
    );
    let figure = answer.figure.unwrap();
    assert_eq!(figure.change_pct, money("4.2857"));
    // Spent 100 + 100 + 110 + 400 = 710 of the 800 named.
    assert_eq!(figure.covered_pct, money("88.75"));
}

#[test]
fn two_prices_of_one_month_five_times_apart_are_suspect_though_each_is_near_the_usual() {
    let mut shop = Shop::three();
    for product in ["bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "100")]);
    }
    // The median is 100: 40 and 200 are within five times of it, not of each other.
    shop.pieces(
        "aa",
        &[("2026-01", "40"), ("2026-01", "200"), ("2026-02", "100")],
    );
    assert_eq!(
        reasons(&shop.rub())[0],
        ("aa", PersonalInflationReason::Suspect, 3, false)
    );
}

#[test]
fn a_slow_rise_over_many_months_is_counted() {
    let mut shop = Shop::three();
    let months = ["2026-01", "2026-03", "2026-05", "2026-07"];
    for product in ["bb", "cc"] {
        shop.pieces(product, &months.map(|month| (month, "100")));
    }
    // Eightfold in all, twofold a step; the median is 300.
    shop.pieces(
        "aa",
        &[
            (months[0], "100"),
            (months[1], "200"),
            (months[2], "400"),
            (months[3], "800"),
        ],
    );
    let answer = shop.rub();
    assert_eq!(reasons(&answer), []);
    assert_eq!(answer.figure.unwrap().products[0].change_pct, money("700"));
}

#[test]
fn a_price_below_one_keeps_its_digits() {
    let mut shop = Shop::with(&[("aa", Some("g")), ("bb", None), ("cc", None)]);
    for product in ["bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "100")]);
    }
    shop.buy("2026-01", "aa", "0.02", Some("500"))
        .buy("2026-02", "aa", "0.07", Some("600"));
    let figure = shop.figure();
    let row = &figure.products[0];
    assert_eq!(row.product_id, "aa");
    assert_eq!(row.first_price, money("0.00004"));
    assert_eq!(row.last_price, money("0.0001167"));
    assert_eq!(row.change_pct, money("191.6667"));
}

#[test]
fn a_tiny_quantity_is_counted_exactly() {
    let mut shop = Shop::with(&[("aa", Some("kg")), ("bb", None), ("cc", None)]);
    for product in ["bb", "cc"] {
        shop.pieces(product, &[("2026-01", "1"), ("2026-02", "1")]);
    }
    shop.buy("2026-01", "aa", "3", Some("0.0000001"))
        .buy("2026-02", "aa", "6", Some("0.0000001"));
    // 0.0000002 · 30 000 000 + 4 = 10, then 12 + 4 = 16.
    let figure = shop.figure();
    assert_eq!(figure.change_pct, money("60"));
    assert_eq!(figure.products[0].last_price, money("60000000"));
}

#[test]
fn prices_too_large_to_compare_are_an_error_and_not_a_panic() {
    // The largest price an operation takes; the unit price, five times it, a hundred times it do not fit in turn.
    let huge = "1000000000000000000";
    for quantity in ["0.000000000001", "0.000000000015", "0.0000000001"] {
        let mut shop = Shop::with(&[("aa", Some("kg")), ("bb", None), ("cc", None)]);
        for product in ["aa", "bb", "cc"] {
            for month in ["2026-01", "2026-02"] {
                shop.buy(month, product, huge, Some(quantity));
            }
        }
        let refused = personal_inflation(&shop.0, ASKED, ZONE).unwrap_err();
        assert!(refused.to_string().contains("too large to compare"));
    }
}

#[test]
fn a_line_titled_as_a_product_counts_without_a_link() {
    let mut shop = Shop::three();
    for product in ["aa", "bb", "cc"] {
        shop.pieces(product, &[("2026-01", "100"), ("2026-02", "110")]);
    }
    let linked = shop.answer();
    for tx in &mut shop.0.transactions {
        tx.meta_mut().items[0].product_id = None;
    }
    assert_eq!(shop.answer(), linked);
}

#[test]
fn the_price_after_its_discounts_is_the_one_compared() {
    let mut shop = Shop::three();
    shop.pieces("aa", &[("2026-01", "100")])
        .pieces("bb", &[("2026-01", "50")])
        .pieces("cc", &[("2026-01", "10"), ("2026-05", "10")])
        .line(
            "2026-05",
            "rub",
            PurchaseItem {
                discount: Some(money("20")),
                ..item("aa", "120", None)
            },
        )
        .buy("2026-05", "bb", "60", None);
    shop.0
        .transactions
        .last_mut()
        .unwrap()
        .meta_mut()
        .items_discount = Some(money("10"));
    assert_eq!(shop.figure().change_pct, Amount::ZERO);
}
