//! A first guess at a rule for a text nobody wrote a rule for: the text cut into pieces, and what each of them
//! looks like. The user corrects it by tapping the pieces, so a guess may be wrong but never hidden.

use std::ops::Range;
use std::sync::LazyLock;

use kopek_model::{BankField as Field, BankPiece as Piece, BankRuleDraft as Draft, BankRuleKind};
use regex::Regex;

use crate::number::{self, AMOUNT, CURRENCY};
use crate::parse::{Capture, cut};

static PIECE: LazyLock<Option<Regex>> = LazyLock::new(|| {
    Regex::new(&format!(
        r"(?i)(?P<space>\s+)|(?P<number>{AMOUNT})|(?P<currency>{CURRENCY})|(?P<word>\p{{L}}+)|(?s:.)"
    ))
    .ok()
});

#[derive(Clone, Copy, PartialEq, Eq)]
enum Shape {
    Number,
    Currency,
    Word,
    Space,
    Sign,
}

struct Pieces {
    pieces: Vec<Piece>,
    shapes: Vec<Shape>,
}

/// Word beginnings, lower case. A name starting with one of them is not a shop.
const BALANCE: &[&str] = &["баланс", "остат", "доступн", "balance", "available"];
const CARD: &[&str] = &[
    "карт",
    "счет",
    "счёт",
    "card",
    "account",
    "visa",
    "mastercard",
    "мир",
];
const REFUND: &[&str] = &["возврат", "refund", "отмена"];
const INCOME: &[&str] = &[
    "пополнен",
    "зачислен",
    "поступлен",
    "зарплат",
    "кешбэк",
    "кэшбэк",
    "начислен",
    "received",
    "deposit",
    "credited",
    "salary",
];
const TRANSFER: &[&str] = &["перевод", "перевел", "перевёл", "перевела", "transfer"];
const INCOMING: &[&str] = &[
    "вам",
    "входящ",
    "получен",
    "from",
    "incoming",
    "received",
    "перевел",
    "перевёл",
    "перевела",
];
const EXPENSE: &[&str] = &[
    "покупк",
    "оплат",
    "списан",
    "платеж",
    "платёж",
    "снят",
    "выдач",
    "операци",
    "purchase",
    "payment",
    "paid",
    "spent",
    "withdraw",
];
const REFUSED: &[&str] = &[
    "отказ",
    "отклонен",
    "отклонён",
    "недостаточно",
    "declined",
    "refused",
    "insufficient",
];

fn starts(word: &str, beginnings: &[&str]) -> bool {
    let word = word.to_lowercase();
    beginnings
        .iter()
        .any(|beginning| word.starts_with(beginning))
}

impl Pieces {
    fn cut(text: &str) -> Self {
        let mut pieces = Vec::new();
        let mut shapes = Vec::new();
        let found = PIECE
            .as_ref()
            .into_iter()
            .flat_map(|all| all.captures_iter(text));
        for one in found {
            let shape = [
                ("number", Shape::Number),
                ("currency", Shape::Currency),
                ("word", Shape::Word),
                ("space", Shape::Space),
            ]
            .into_iter()
            .find(|(name, _)| one.name(name).is_some())
            .map_or(Shape::Sign, |(_, shape)| shape);
            pieces.push(Piece {
                text: one[0].to_string(),
                field: None,
            });
            shapes.push(shape);
        }
        Self { pieces, shapes }
    }

    fn word(&self, index: usize) -> Option<&str> {
        matches!(self.shapes[index], Shape::Word | Shape::Currency)
            .then(|| self.pieces[index].text.as_str())
    }

    fn has(&self, beginnings: &[&str]) -> bool {
        (0..self.pieces.len())
            .filter_map(|index| self.word(index))
            .any(|word| starts(word, beginnings))
    }

    /// The neighbour on either side of a piece, a space between them or not.
    fn next(&self, index: usize) -> Option<usize> {
        (index + 1..self.pieces.len()).find(|&other| self.shapes[other] != Shape::Space)
    }

    fn previous(&self, index: usize) -> Option<usize> {
        (0..index)
            .rev()
            .find(|&other| self.shapes[other] != Shape::Space)
    }

    fn currency_by(&self, number: usize) -> Option<usize> {
        [self.next(number), self.previous(number)]
            .into_iter()
            .flatten()
            .find(|&index| {
                self.shapes[index] == Shape::Currency
                    && self.pieces[index].field.is_none()
                    && number::currency(&self.pieces[index].text).is_some()
            })
    }

    /// Whether one of the last few words before a piece begins so, the sentence being the same.
    fn follows(&self, index: usize, beginnings: &[&str]) -> bool {
        (0..index)
            .rev()
            .take_while(|&other| !matches!(self.pieces[other].text.as_str(), "." | ";" | "\n"))
            .filter_map(|other| self.word(other))
            .take(3)
            .any(|word| starts(word, beginnings))
    }

    /// The sums: the balance by the words before it, the first other one is the operation's.
    fn mark_sums(&mut self) -> bool {
        let mut amount = false;
        let mut balance = false;
        for index in 0..self.pieces.len() {
            if self.shapes[index] != Shape::Number
                || number::amount(&self.pieces[index].text).is_none()
            {
                continue;
            }
            let Some(currency) = self.currency_by(index) else {
                continue;
            };
            if self.follows(index, BALANCE) {
                if !balance {
                    self.pieces[index].field = Some(Field::Balance);
                    balance = true;
                }
            } else if !amount {
                self.pieces[index].field = Some(Field::Amount);
                self.pieces[currency].field = Some(Field::Currency);
                amount = true;
            }
        }
        amount
    }

    fn mark_card(&mut self) -> bool {
        let found = (0..self.pieces.len()).find(|&index| {
            let digits = &self.pieces[index].text;
            self.pieces[index].field.is_none()
                && digits.len() == 4
                && digits.bytes().all(|byte| byte.is_ascii_digit())
                && self.previous(index).is_some_and(|before| {
                    matches!(self.pieces[before].text.as_str(), "*" | "•" | "·" | "…")
                        || self.word(before).is_some_and(|word| starts(word, CARD))
                })
        });
        if let Some(index) = found {
            self.pieces[index].field = Some(Field::Mask);
        }
        found.is_some()
    }

    /// A part between two marks made of words only, none of them a bank's own: most likely the shop or the person.
    fn shop(&self) -> Option<Range<usize>> {
        let ends = |index: usize| {
            matches!(self.pieces[index].text.as_str(), "." | "," | ";" | ":")
                || self.pieces[index].text.contains('\n')
        };
        let mut start = 0;
        for end in 0..=self.pieces.len() {
            if end < self.pieces.len() && !ends(end) {
                continue;
            }
            let part = start..end;
            start = end + 1;
            let plain = part.clone().all(|index| {
                self.pieces[index].field.is_none() && self.shapes[index] != Shape::Number
            });
            let own = [BALANCE, CARD, REFUND, INCOME, TRANSFER, EXPENSE, REFUSED]
                .into_iter()
                .any(|list| {
                    part.clone()
                        .filter_map(|index| self.word(index))
                        .any(|word| starts(word, list))
                });
            let mut words = part.filter(|&index| self.word(index).is_some());
            if let (true, false, Some(first)) = (plain, own, words.next()) {
                return Some(first..words.next_back().unwrap_or(first) + 1);
            }
        }
        None
    }

    fn mark_shop(&mut self) -> bool {
        let Some(range) = self.shop() else {
            return false;
        };
        for piece in &mut self.pieces[range] {
            piece.field = Some(Field::Merchant);
        }
        true
    }
}

fn kind(parts: &[&Pieces], has_sum: bool) -> BankRuleKind {
    let has = |list: &[&str]| parts.iter().any(|part| part.has(list));
    if !has_sum || has(REFUSED) {
        BankRuleKind::Ignore
    } else if has(REFUND) {
        BankRuleKind::Refund
    } else if has(TRANSFER) {
        if has(INCOMING) {
            BankRuleKind::TransferIn
        } else {
            BankRuleKind::TransferOut
        }
    } else if has(INCOME) && !has(EXPENSE) {
        BankRuleKind::Income
    } else {
        BankRuleKind::Expense
    }
}

/// Cuts a notification into pieces and guesses what they are. `app` is the name of the app that sent it: a title
/// that only repeats it is no shop.
pub fn suggest(capture: &Capture, app: &str) -> Draft {
    let body = match cut(&capture.big_text) {
        "" => cut(&capture.text),
        expanded => expanded,
    };
    let title_text = cut(&capture.title);
    let mut title = Pieces::cut(title_text);
    let mut text = Pieces::cut(body);
    let has_sum = text.mark_sums() || title.mark_sums();
    if !text.mark_card() {
        title.mark_card();
    }
    let kind = kind(&[&title, &text], has_sum);
    let names_app = title_text.to_lowercase() == app.trim().to_lowercase();
    if kind != BankRuleKind::Ignore && (names_app || !title.mark_shop()) {
        text.mark_shop();
    }
    Draft {
        kind,
        title: title.pieces,
        text: text.pieces,
        currency: None,
    }
}

#[cfg(test)]
#[path = "suggest_tests.rs"]
mod tests;
