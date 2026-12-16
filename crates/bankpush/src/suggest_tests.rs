//! Every wording and number is made up.

use super::*;

fn capture(title: &str, text: &str) -> Capture {
    Capture {
        title: title.into(),
        text: text.into(),
        big_text: String::new(),
    }
}

fn drafted(title: &str, text: &str) -> (BankRuleKind, String, String) {
    let draft = suggest(&capture(title, text), "Demo Bank");
    let show = |pieces: &[Piece]| crate::compose::template(pieces);
    (draft.kind, show(&draft.title), show(&draft.text))
}

#[test]
fn guesses_the_sum_the_shop_the_card_and_the_balance() {
    for (title, text, kind, title_rule, text_rule) in [
        (
            "Demo Bank",
            "Покупка 1 250,50 ₽. Тест Кафе. Карта *1111. Доступно 10 000 ₽",
            BankRuleKind::Expense,
            "Demo Bank",
            "Покупка {amount} {currency}. {merchant}. Карта *{mask}. Доступно {balance} ₽",
        ),
        (
            "Тест Маркет",
            "Покупка на 500 ₽, счет RUB. Доступно 1 000 ₽",
            BankRuleKind::Expense,
            "{merchant}",
            "Покупка на {amount} {currency}, счет RUB. Доступно {balance} ₽",
        ),
        (
            "Пополнение",
            "+3000р. Баланс: 5000р",
            BankRuleKind::Income,
            "Пополнение",
            "{amount}{currency} Баланс: {balance}р",
        ),
        (
            "Demo Bank",
            "Paid $12.50, Example Store, card 1111",
            BankRuleKind::Expense,
            "Demo Bank",
            "Paid {currency}{amount}, {merchant}, card {mask}",
        ),
        (
            "Demo Bank",
            "Вам перевод 700 RUB. Анна П",
            BankRuleKind::TransferIn,
            "Demo Bank",
            "Вам перевод {amount} {currency}. {merchant}",
        ),
        (
            "Demo Bank",
            "Возврат 99 RUB, Тест Кафе",
            BankRuleKind::Refund,
            "Demo Bank",
            "Возврат {amount} {currency}, {merchant}",
        ),
    ] {
        assert_eq!(
            drafted(title, text),
            (kind, title_rule.to_string(), text_rule.to_string()),
            "{text}"
        );
    }
}

#[test]
fn no_sum_or_a_refused_payment_is_not_an_operation() {
    for text in [
        "Вы вошли в приложение",
        "Отказ: недостаточно средств, 500 ₽",
    ] {
        assert_eq!(drafted("Demo Bank", text).0, BankRuleKind::Ignore, "{text}");
    }
}

#[test]
fn the_pieces_give_the_text_back() {
    let text = "Покупка 1\u{a0}250,50 ₽\nТест «Кафе» №5, VISA1111 🎉 {x}";
    let draft = suggest(&capture("", text), "");
    let joined: String = draft.text.iter().map(|piece| piece.text.as_str()).collect();
    assert_eq!(joined, text);
    assert!(draft.title.is_empty());
    assert!(draft.text.iter().any(|piece| piece.text == "1111"));
}

#[test]
fn a_sum_is_a_number_with_a_currency() {
    for (text, sum) in [
        ("Покупка 500 ₽", true),
        ("Paid $5", true),
        ("Списано 1 200,50 руб.", true),
        ("Заряд 80%", false),
        ("Встреча в 12:30, приходи", false),
        ("Дом 5 рядом с парком", false),
    ] {
        assert_eq!(crate::names_sum(&capture("", text)), sum, "{text}");
    }
}
