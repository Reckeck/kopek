//! Attaching a purchase to an outgoing move of the module, what the rows and the card of an operation say about a
//! purchase, and the drill-down rows (card-fx D12, D18, D20): invented values only.

use super::crypto_purchase_spending_tests::{NOW, card_event, vault_with_purchase};
use crate::error::Error;
use crate::ipc_contract::cryptotrack::operations::{
    CryptoListOperationsInput, CryptoOperationDetailInput,
};
use crate::ipc_contract::cryptotrack::purchases::{
    CryptoSetPurchaseInput, ListCardPurchasesInput, PurchaseSource,
};
use crate::money::crypto_purchases::Counted;
use crate::planning::flows::Basis;
use crate::reports::budget_overview::budget_overview;
use crate::service::test_support::*;
use crate::time::unix_secs;
use crate::usecases::cryptotrack::operations::{crypto_list_operations, crypto_operation_detail};
use crate::usecases::cryptotrack::purchases::{crypto_set_purchase, list_card_purchases};
use kopek_model::{AttachedPurchase, CryptoDirection, PurchaseState};
use pretty_assertions::assert_eq;

fn move_out(id: &str, time: &str) -> kopek_model::CryptoTx {
    let mut event = card_event(id, time, PurchaseState::Cleared, CryptoDirection::Out);
    event.purchase = None;
    event.chain = kopek_model::Chain::Ethereum;
    event.to = "0xaaaa000000000000000000000000000000000001".into();
    event
}

fn attach(price: &str, currency: &str, shop: Option<&str>) -> Option<AttachedPurchase> {
    Some(AttachedPurchase {
        price: amount(price),
        price_currency: currency.into(),
        shop: shop.map(Into::into),
    })
}

fn set(event_id: &str, purchase: Option<AttachedPurchase>) -> CryptoSetPurchaseInput {
    CryptoSetPurchaseInput {
        event_id: event_id.into(),
        purchase,
    }
}

fn detail(
    vault: &crate::service::Session,
    id: &str,
) -> crate::ipc_contract::cryptotrack::operations::CryptoOperationDetail {
    crypto_operation_detail(
        &vault.books(),
        &CryptoOperationDetailInput {
            id: id.into(),
            with_candidates: false,
        },
    )
    .unwrap()
}

#[test]
fn a_purchase_attached_to_an_outgoing_move_is_spending_and_can_be_taken_off() {
    let (_dir, mut vault) = vault_with_purchase(false);
    vault.doc.crypto_events = vec![move_out("move:1", "2026-11-10T10:00:00Z")];
    let before = detail(&vault, "move:1");
    assert!(before.can_attach && before.purchase.is_none() && before.attached.is_none());

    crypto_set_purchase(
        &mut vault,
        &set("move:1", attach("1050", " thb ", Some("  Invented Shop "))),
    )
    .unwrap();
    let after = detail(&vault, "move:1");
    let purchase = after.purchase.expect("a purchase now");
    assert_eq!(purchase.counted, Counted::Yes);
    assert_eq!(purchase.shop.as_deref(), Some("Invented Shop"));
    assert_eq!(purchase.price_currency.as_deref(), Some("THB"));
    assert_eq!(
        (purchase.price_source, purchase.shop_source),
        (PurchaseSource::User, PurchaseSource::User)
    );
    assert_eq!(
        after.row.purchase.as_ref().unwrap().price,
        Some(amount("1050"))
    );
    assert!(after.row.corrected);
    assert_eq!(vault.books().crypto_purchases().payments.len(), 1);
    assert_eq!(
        vault.doc.crypto_events[0].purchase, None,
        "the event is never edited"
    );

    crypto_set_purchase(&mut vault, &set("move:1", None)).unwrap();
    let gone = detail(&vault, "move:1");
    assert!(gone.purchase.is_none() && gone.attached.is_none() && gone.can_attach);
    assert!(vault.books().crypto_purchases().payments.is_empty());
    crypto_set_purchase(&mut vault, &set("move:1", None)).unwrap();
}

#[test]
fn a_blank_shop_is_dropped_and_a_bad_attachment_is_refused() {
    let (_dir, mut vault) = vault_with_purchase(false);
    vault.doc.crypto_events = vec![move_out("move:1", "2026-11-10T10:00:00Z")];
    crypto_set_purchase(&mut vault, &set("move:1", attach("5", "THB", Some("   ")))).unwrap();
    assert_eq!(
        vault.doc.crypto_overrides[0]
            .attached
            .as_ref()
            .unwrap()
            .shop,
        None
    );
    for bad in [
        attach("0", "THB", None),
        attach("5", "  ", None),
        attach("5", "THB", Some(&"S".repeat(201))),
    ] {
        let err = crypto_set_purchase(&mut vault, &set("move:1", bad)).unwrap_err();
        assert!(matches!(err, Error::InvalidInput(_)), "{err:?}");
    }
    let missing =
        crypto_set_purchase(&mut vault, &set("nope", attach("5", "THB", None))).unwrap_err();
    assert!(matches!(missing, Error::NotFound(_)), "{missing:?}");
}

#[test]
fn an_incoming_or_non_transfer_operation_takes_no_purchase() {
    let (_dir, mut vault) = vault_with_purchase(false);
    let mut incoming = move_out("in:1", "2026-11-10T10:00:00Z");
    incoming.legs[0].direction = CryptoDirection::In;
    let mut swap = move_out("swap:1", "2026-11-10T10:00:00Z");
    swap.kind = kopek_model::CryptoTxKind::Swap;
    vault.doc.crypto_events = vec![incoming, swap];
    for id in ["in:1", "swap:1"] {
        assert!(!detail(&vault, id).can_attach);
        let err = crypto_set_purchase(&mut vault, &set(id, attach("5", "THB", None))).unwrap_err();
        assert!(matches!(err, Error::InvalidInput(_)), "{id}: {err:?}");
    }
    assert!(vault.doc.crypto_overrides.is_empty());
}

#[test]
fn the_user_price_wins_on_a_purchase_the_source_described() {
    let (_dir, mut vault) = vault_with_purchase(true);
    crypto_set_purchase(&mut vault, &set("card:A", attach("2000", "THB", None))).unwrap();
    let card = detail(&vault, "card:A").purchase.unwrap();
    assert_eq!(card.price, Some(amount("2000")));
    assert_eq!(card.price_source, PurchaseSource::User);
    assert_eq!(card.shop_source, PurchaseSource::Source);
    assert_eq!(card.shop.as_deref(), Some("Invented Market"));
    assert_eq!(card.fee, Some(amount("2")));
    assert_eq!(
        card.cost.expect("counted, with a cost").price,
        amount("2000")
    );
}

#[test]
fn a_row_carries_the_categories_the_budget_uses_and_says_when_they_were_guessed() {
    let (_dir, vault) = vault_with_purchase(true);
    let page = crypto_list_operations(&vault.books(), &CryptoListOperationsInput::default());
    let row = &page.items[0];
    assert_eq!(row.categories, vec!["groceries".to_string()], "by its MCC");
    let purchase = row.purchase.as_ref().unwrap();
    assert!(purchase.categories_guessed);
    assert_eq!(purchase.shop.as_deref(), Some("Invented Market"));
    assert_eq!(purchase.state, PurchaseState::Cleared);
}

#[test]
fn a_row_says_what_its_menu_can_offer_exactly_as_the_card_does() {
    let (_dir, mut vault) = vault_with_purchase(true);
    let mut incoming = move_out("in:1", "2026-11-09T10:00:00Z");
    incoming.legs[0].direction = CryptoDirection::In;
    let mut to_own = move_out("own:1", "2026-11-08T10:00:00Z");
    to_own.to = "0xbbbb000000000000000000000000000000000002".into();
    let mut own_account = vault.doc.crypto_accounts[0].clone();
    own_account.id = "own-account".into();
    own_account.chain = kopek_model::Chain::Ethereum;
    own_account.address.clone_from(&to_own.to);
    vault.doc.crypto_accounts.push(own_account);
    vault
        .doc
        .crypto_events
        .extend([move_out("move:1", "2026-11-10T10:00:00Z"), incoming, to_own]);
    let offers = |vault: &crate::service::Session| {
        crypto_list_operations(&vault.books(), &CryptoListOperationsInput::default())
            .items
            .into_iter()
            .map(|row| {
                let card = detail(vault, &row.id);
                assert_eq!(row.can_attach, card.can_attach, "{}", row.id);
                let attached = row.purchase.is_some_and(|purchase| purchase.attached);
                assert_eq!(attached, card.attached.is_some(), "{}", row.id);
                (row.id, (row.can_attach, attached))
            })
            .collect::<std::collections::BTreeMap<_, _>>()
    };
    let before = offers(&vault);
    assert_eq!(before["card:A"], (true, false));
    assert_eq!(before["move:1"], (true, false));
    assert_eq!(before["in:1"], (false, false));
    assert_eq!(
        before["own:1"],
        (false, false),
        "a move to the user's own account is not a purchase"
    );
    for id in ["card:A", "move:1"] {
        crypto_set_purchase(&mut vault, &set(id, attach("1050", "THB", None))).unwrap();
    }
    let after = offers(&vault);
    assert_eq!(after["card:A"], (true, true));
    assert_eq!(after["move:1"], (true, true));
}

#[test]
fn why_a_purchase_is_not_counted_is_on_its_card() {
    let (_dir, mut vault) = vault_with_purchase(true);
    vault
        .doc
        .stores
        .iter_mut()
        .for_each(|store| store.crypto_account_id = None);
    assert_eq!(
        detail(&vault, "card:A").purchase.unwrap().counted,
        Counted::NoWallet
    );
}

#[test]
fn a_page_of_rows_projects_the_purchases_once() {
    let (_dir, mut vault) = vault_with_purchase(true);
    for number in 0..30 {
        vault.doc.crypto_events.push(card_event(
            &format!("card:{number:02}"),
            "2026-11-11T10:00:00Z",
            PurchaseState::Cleared,
            CryptoDirection::Out,
        ));
    }
    let books = vault.books();
    let before = crate::money::books::BUILDS.with(std::cell::Cell::get);
    let page = crypto_list_operations(&books, &CryptoListOperationsInput::default());
    assert_eq!(page.items.len(), 31);
    assert!(page.items.iter().all(|row| row.purchase.is_some()));
    assert!(std::ptr::eq(
        books.crypto_purchases(),
        books.crypto_purchases()
    ));
    let built = crate::money::books::BUILDS.with(std::cell::Cell::get) - before;
    assert_eq!(built, 1, "one rate book for the whole page, none per row");
}

fn november_input(category: Option<&str>) -> ListCardPurchasesInput {
    ListCardPurchasesInput {
        from: "2026-11-01".into(),
        to: "2026-11-30".into(),
        category: category.map(Into::into),
        ..ListCardPurchasesInput::default()
    }
}

#[test]
fn the_rows_of_a_category_and_a_month_add_up_to_the_purchases_part_of_the_budget() {
    let (_dir, mut vault) = vault_with_purchase(true);
    vault.doc.crypto_events.push(card_event(
        "card-refund:R",
        "2026-12-03T10:00:00Z",
        PurchaseState::Refund,
        CryptoDirection::In,
    ));
    let books = vault.books();
    let now = unix_secs(NOW).unwrap();
    let budget = |month: &str| {
        budget_overview(&books, month, Basis::Period, now, "UTC")
            .unwrap()
            .categories
            .iter()
            .find(|category| category.category_id == "groceries")
            .map_or(amount("0"), |category| category.spent)
    };
    let november = list_card_purchases(&books, &november_input(Some("groceries")), "UTC").unwrap();
    let sum = |rows: &[crate::ipc_contract::cryptotrack::purchases::CardPurchaseRow]| {
        rows.iter()
            .fold(amount("0"), |total, row| total + row.value.unwrap())
    };
    assert_eq!(sum(&november), amount("52"));
    assert_eq!(
        budget("2026-11"),
        amount("92"),
        "40 by hand and the purchase"
    );
    assert_eq!(budget("2026-11") - amount("40"), sum(&november));
    let december = list_card_purchases(
        &books,
        &ListCardPurchasesInput {
            from: "2026-12-01".into(),
            to: "2026-12-31".into(),
            category: Some("groceries".into()),
            ..ListCardPurchasesInput::default()
        },
        "UTC",
    )
    .unwrap();
    assert_eq!((december.len(), december[0].refund), (1, true));
    assert_eq!(sum(&december), amount("-52"));
    assert_eq!(
        budget("2026-12"),
        sum(&december),
        "the refund lowers its own month"
    );
}

#[test]
fn the_filters_of_the_drill_down_narrow_the_rows_and_the_newest_comes_first() {
    let (_dir, mut vault) = vault_with_purchase(true);
    vault.doc.crypto_events.push(card_event(
        "card:B",
        "2026-11-12T10:00:00Z",
        PurchaseState::Pending,
        CryptoDirection::Out,
    ));
    let books = vault.books();
    let all = list_card_purchases(&books, &november_input(None), "UTC").unwrap();
    assert_eq!(
        all.iter()
            .map(|row| row.event_id.as_str())
            .collect::<Vec<_>>(),
        ["card:B", "card:A"]
    );
    assert_eq!(all[0].day, "2026-11-12");
    assert_eq!(all[0].currency, "usd");
    assert_eq!(all[0].state, PurchaseState::Pending);
    assert!(
        list_card_purchases(&books, &november_input(Some("transport")), "UTC")
            .unwrap()
            .is_empty()
    );
    assert_eq!(
        list_card_purchases(&books, &november_input(Some("")), "UTC")
            .unwrap()
            .len(),
        0
    );
    let one = ListCardPurchasesInput {
        ids: Some(vec!["card:A".into()]),
        ..november_input(None)
    };
    assert_eq!(list_card_purchases(&books, &one, "UTC").unwrap().len(), 1);
    let wallet = books
        .doc()
        .stores
        .iter()
        .find(|store| store.crypto_account_id.is_some())
        .unwrap();
    let in_wallet = ListCardPurchasesInput {
        store_id: Some(wallet.id.clone()),
        ..november_input(None)
    };
    assert_eq!(
        list_card_purchases(&books, &in_wallet, "UTC")
            .unwrap()
            .len(),
        2
    );
    let elsewhere = ListCardPurchasesInput {
        store_id: Some("nobody".into()),
        ..november_input(None)
    };
    assert!(list_card_purchases(&books, &elsewhere, "UTC").is_err());
}

#[test]
fn the_rows_cut_the_month_where_the_budget_cuts_it() {
    let (_dir, mut vault) = vault_with_purchase(false);
    vault.doc.crypto_events.push(card_event(
        "late",
        "2026-10-31T20:30:00Z",
        PurchaseState::Cleared,
        CryptoDirection::Out,
    ));
    let books = vault.books();
    let listed = |zone: &str| {
        list_card_purchases(&books, &november_input(None), zone)
            .unwrap()
            .iter()
            .any(|row| row.event_id == "late")
    };
    assert!(!listed("UTC"), "still October in UTC");
    assert!(listed("Asia/Bangkok"), "already November in Bangkok");
}

#[test]
fn a_day_of_the_calendar_counts_the_purchases_its_sum_counts() {
    let (_dir, vault) = vault_with_purchase(true);
    let books = vault.books();
    let now = unix_secs(NOW).unwrap();
    let month = crate::reports::overview::calendar_month(&books, "2026-11", now, "UTC").unwrap();
    for day in &month.days {
        let of_day = ListCardPurchasesInput {
            from: day.date.clone(),
            to: day.date.clone(),
            ..ListCardPurchasesInput::default()
        };
        let purchases = list_card_purchases(&books, &of_day, "UTC").unwrap().len();
        let own = vault
            .doc
            .transactions
            .iter()
            .filter(|tx| tx.meta().timestamp.starts_with(&day.date))
            .count();
        assert_eq!(day.tx_count as usize, own + purchases, "{}", day.date);
    }
    assert!(
        list_card_purchases(&books, &november_input(None), "UTC")
            .unwrap()
            .len()
            == 1
    );
}
