//! Every wording and number is made up.

use super::*;
use crate::{Kind, suggest};

const TEXT: &str = "Покупка 1 250,50 ₽. Тест Кафе. Карта *1111. Доступно 10 000 ₽";

fn capture(title: &str, text: &str) -> Capture {
    Capture {
        title: title.into(),
        text: text.into(),
        big_text: String::new(),
    }
}

fn mark(draft: &mut Draft, text: &str, field: Option<Field>) {
    draft
        .text
        .iter_mut()
        .filter(|piece| piece.text == text)
        .for_each(|piece| piece.field = field);
}

/// A draft saved as it is reads the notification it was made from, and the next one like it.
#[test]
fn a_draft_is_a_working_rule() {
    let seen = capture("Demo Bank", TEXT);
    let shown = preview(&suggest(&seen, "Demo Bank"), &seen);
    assert_eq!(shown.problem, None);
    let rules = alone(&shown.rule.unwrap()).unwrap();
    let next = capture(
        "Demo Bank",
        "Покупка 90 ₽. Другой Магазин № 7. Карта *2222. Доступно 1,5 ₽",
    );
    for (one, shop, mask) in [
        (&seen, "Тест Кафе", "1111"),
        (&next, "Другой Магазин № 7", "2222"),
    ] {
        let Outcome::Operation(operation) = parse(&rules, one) else {
            panic!("{shop} is not read");
        };
        assert_eq!(operation.merchant.as_deref(), Some(shop));
        assert_eq!(operation.mask.as_deref(), Some(mask));
        assert_eq!(operation.currency, "RUB");
    }
}

#[test]
fn says_what_a_draft_lacks() {
    let seen = capture("Demo Bank", TEXT);
    let whole = suggest(&seen, "Demo Bank");
    let problem = |change: &dyn Fn(&mut Draft)| {
        let mut draft = whole.clone();
        change(&mut draft);
        preview(&draft, &seen).problem
    };
    assert_eq!(
        problem(&|draft| mark(draft, "1 250,50", None)),
        Some(Problem::NoAmount)
    );
    assert_eq!(
        problem(&|draft| mark(draft, "₽", None)),
        Some(Problem::NoCurrency)
    );
    assert_eq!(
        problem(&|draft| {
            mark(draft, "₽", None);
            draft.currency = Some("RUB".into());
        }),
        None
    );
    assert_eq!(
        problem(&|draft| mark(draft, "Карта", Some(Field::Merchant))),
        Some(Problem::Unclear)
    );
    let bare = capture("", "500 ₽");
    assert_eq!(
        preview(&suggest(&bare, ""), &bare).problem,
        Some(Problem::NoWords)
    );
    let code = capture("", "Покупка 500 ₽. Код 4321");
    assert_eq!(
        preview(&suggest(&code, ""), &code).problem,
        Some(Problem::Code)
    );
}

#[test]
fn a_rule_that_skips_needs_no_sum() {
    let seen = capture("Demo Bank", "Скидка 500 ₽ на {кофе}");
    let mut draft = suggest(&seen, "Demo Bank");
    draft.kind = Kind::Ignore;
    draft.title.clear();
    let shown = preview(&draft, &seen);
    assert_eq!((shown.problem, shown.operation), (None, None));
    assert!(shown.rule.unwrap().text.contains("{any}кофе{any}"));
}
