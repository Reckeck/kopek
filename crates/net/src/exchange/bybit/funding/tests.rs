use serde_json::json;

use super::*;

fn row(direction: &str, coin: &str, amount: &str, cursor: &str) -> Value {
    json!({
        "currency": coin, "ioDirection": direction, "txnAmt": amount,
        "createTime": "1765000000", "showBusiType": "fundingAccountRecordBybitCard",
        "currcCursor": cursor, "memberId": 4242, "afterAmt": "99.5", "description": "invented note"
    })
}

#[test]
fn the_window_is_in_seconds_and_strictly_under_a_week() {
    let query = funding_query(1_765_000_000, 1_765_000_000 + 604_799, None).unwrap();
    assert_eq!(
        query,
        "createTimeFrom=1765000000&createTimeTo=1765604799&limit=100"
    );
    assert!(funding_query(1_765_000_000, 1_765_000_000 + 604_800, None).is_err());
    assert!(funding_query(1_765_000_000, 1_765_000_000, None).is_err());
}

#[test]
fn a_cursor_is_url_encoded_and_length_checked() {
    let query = funding_query(10, 20, Some("a b/c=+&")).unwrap();
    assert!(query.ends_with("&cursor=a%20b%2Fc%3D%2B%26"), "{query}");
    assert!(funding_query(10, 20, Some(&"x".repeat(513))).is_err());
    assert!(!funding_query(10, 20, Some("")).unwrap().contains("cursor"));
}

#[test]
fn rows_are_read_and_the_unreadable_are_counted() {
    let result = json!({"list": [
        row("O", "USDT", "12.50", "c-1"),
        row("I", "USD", "1.6", "c-2"),
        row("X", "USD", "1", "c-3"),
        {"currency": "USD", "ioDirection": "I", "txnAmt": "oops", "createTime": "1", "showBusiType": "k", "currcCursor": "c-4"},
    ], "nextPageCursor": "next page"});
    let page = read_funding_page(&result).unwrap();
    assert_eq!(page.rows.len(), 2);
    assert_eq!(page.skipped, 2);
    assert_eq!(page.rows[0].direction, FundingDirection::Out);
    assert_eq!(page.rows[1].cursor_id, "c-2");
    assert_eq!(page.rows[0].time_secs, 1_765_000_000);
    assert_eq!(page.next_cursor.as_deref(), Some("next page"));
}

#[test]
fn a_missing_list_is_an_error_and_null_is_empty() {
    assert!(read_funding_page(&json!({})).is_err());
    let empty = read_funding_page(&json!({"list": null, "nextPageCursor": ""})).unwrap();
    assert!(empty.rows.is_empty() && empty.next_cursor.is_none());
}

#[test]
fn a_row_shows_no_amount_and_keeps_no_member_or_balance() {
    let page = read_funding_page(&json!({"list": [row("O", "USDT", "12.50", "c-1")]})).unwrap();
    let shown = format!("{:?}", page.rows[0]);
    assert!(!shown.contains("12.5") && !shown.contains("USDT") && !shown.contains("c-1"));
    assert!(!shown.contains("4242") && !shown.contains("99.5"));
}

#[test]
fn the_rate_limit_stays_apart() {
    let envelope: super::super::ApiEnvelope<Value> =
        serde_json::from_value(json!({"retCode": 10006, "retMsg": "Too many visits"})).unwrap();
    assert!(matches!(
        card_result(envelope),
        Err(CardReadError::RateLimited)
    ));
}

#[test]
fn the_type_name_is_kept_trimmed_and_cut_and_may_be_missing() {
    let mut named = row("I", "USDT", "1", "c-1");
    named["showBusiTypeEn"] = json!("  Airdrop ");
    let mut long = row("I", "USDT", "1", "c-2");
    long["showBusiTypeEn"] = json!("Ж".repeat(100));
    let unnamed = row("I", "USDT", "1", "c-3");
    let page = read_funding_page(&json!({"list": [named, long, unnamed]})).unwrap();
    assert_eq!(page.rows[0].kind_name.as_deref(), Some("Airdrop"));
    assert_eq!(page.rows[1].kind_name.as_ref().unwrap().chars().count(), 64);
    assert_eq!(page.rows[2].kind_name, None);
}
