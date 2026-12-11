use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use super::*;

fn envelope(value: Value) -> ApiEnvelope<Value> {
    serde_json::from_value(value).unwrap()
}

fn cleared() -> Value {
    json!({
        "txnId": "T-100", "orderNo": "O-100", "side": 3, "tradeStatus": 1, "status": "1",
        "txnCreate": "1765000000000",
        "paidAmount": "56.000000000000000000", "paidCurrency": "THB",
        "billAmount": "1.570000000000000000", "foreignTransactionFee": "0.031400000000000000",
        "basicAmount": "1.601400000000000000", "basicCurrency": "USD",
        "merchName": "Invented Cafe", "merchCountry": "THA", "merchCity": "  Invented City ",
        "mccCode": "5814",
        "consumeIdLifecycle": "L-1", "cryptoSold": false, "cryptoBuy": false,
        "cryptoBuyAmount": "0", "cryptoBuyCurrency": "",
        "pan4": "1234", "pan6": "123456", "uid": 4242
    })
}

fn page_of(rows: Vec<Value>, total: i64, page_no: i64) -> Value {
    json!({"data": rows, "totalCount": total, "pageNo": page_no, "pageSize": 100})
}

fn records(result: &Value) -> CardPage<CardRecord> {
    read_page(result, 1, parse_record).unwrap()
}

#[test]
fn only_the_two_read_paths_can_be_posted() {
    let paths: Vec<&str> = CardReadPath::ALL.iter().map(|path| path.as_str()).collect();
    assert_eq!(
        paths,
        [
            "/v5/card/transaction/query-asset-records",
            "/v5/card/reward/points/records"
        ]
    );
    for path in CardReadPath::ALL {
        assert!(!path.as_str().contains("order") && !path.as_str().contains("withdraw"));
    }
}

#[test]
fn a_post_is_signed_over_its_body_like_the_python_value() {
    let body = records_body(CardRecordKind::Authorised, 1).to_string();
    assert_eq!(
        body,
        r#"{"limit":100,"page":1,"type":"SIDE_QUERY_AUTH_ALL"}"#
    );
    let headers = BybitClient::signed_headers(
        "testkey",
        "0123456789abcdef0123456789abcdef",
        5000,
        1_700_000_000_000,
        &body,
    )
    .unwrap();
    // hmac.new(secret, timestamp + key + recv_window + body, sha256).hexdigest() in Python.
    assert_eq!(
        headers.get("X-BAPI-SIGN").unwrap(),
        "2cdad6ac3ae1d7fb167a5c6f3852a0d224779f612065c96b61b0c0430ed88337"
    );
}

#[tokio::test]
async fn the_signed_string_and_the_sent_body_are_the_same_bytes() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base: &'static str = Box::leak(format!("http://{}", listener.local_addr().unwrap()).into());
    let server = tokio::spawn(async move {
        let (mut stream, _) = listener.accept().await.unwrap();
        let mut seen = Vec::new();
        let mut chunk = [0u8; 4096];
        loop {
            let read = stream.read(&mut chunk).await.unwrap();
            seen.extend_from_slice(&chunk[..read]);
            let text = String::from_utf8_lossy(&seen).into_owned();
            if let Some((head, rest)) = text.split_once("\r\n\r\n") {
                let length = head
                    .lines()
                    .find_map(|line| {
                        line.to_ascii_lowercase()
                            .strip_prefix("content-length: ")
                            .map(str::to_owned)
                    })
                    .and_then(|value| value.parse::<usize>().ok())
                    .unwrap_or(0);
                if rest.len() >= length {
                    break;
                }
            }
        }
        let reply = r#"{"retCode":0,"retMsg":"OK","result":{"data":[],"totalCount":0,"pageNo":0,"pageSize":100}}"#;
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",
            reply.len()
        );
        stream.write_all(response.as_bytes()).await.unwrap();
        String::from_utf8(seen).unwrap()
    });

    let client = BybitClient::new(base);
    let page = client
        .card_records(
            "testkey",
            "0123456789abcdef0123456789abcdef",
            CardRecordKind::Authorised,
            1,
        )
        .await
        .unwrap();
    assert!(page.items.is_empty() && !page.has_next);

    let request = server.await.unwrap();
    let (head, body) = request.split_once("\r\n\r\n").unwrap();
    assert!(head.starts_with("POST /v5/card/transaction/query-asset-records "));
    assert!(
        head.to_ascii_lowercase()
            .contains("content-type: application/json")
    );
    let header = |name: &str| {
        head.lines()
            .find_map(|line| {
                line.to_ascii_lowercase()
                    .strip_prefix(&format!("{name}: "))
                    .map(str::to_owned)
            })
            .unwrap()
    };
    let signed = BybitClient::signed_headers(
        "testkey",
        "0123456789abcdef0123456789abcdef",
        5000,
        header("x-bapi-timestamp").parse().unwrap(),
        body,
    )
    .unwrap();
    assert_eq!(
        header("x-bapi-sign"),
        signed.get("X-BAPI-SIGN").unwrap().to_str().unwrap()
    );
    assert_eq!(
        body,
        r#"{"limit":100,"page":1,"type":"SIDE_QUERY_AUTH_ALL"}"#
    );
}

#[test]
fn the_kinds_ask_for_their_own_list() {
    assert_eq!(
        CardRecordKind::Cleared.query_type(),
        "SIDE_QUERY_FINANCIAL_ALL"
    );
    assert_eq!(
        CardRecordKind::Authorised.query_type(),
        "SIDE_QUERY_AUTH_ALL"
    );
}

#[test]
fn a_cleared_record_keeps_every_figure_as_an_exact_amount() {
    let page = records(&page_of(vec![cleared()], 1, 1));
    let record = &page.items[0];
    assert_eq!(record.side, CardSide::Cleared);
    assert_eq!(record.trade_status, CardTradeStatus::Completed);
    assert_eq!(record.time_ms, 1_765_000_000_000);
    assert_eq!(record.price, Some(Amount::parse("56").unwrap()));
    assert_eq!(record.price.unwrap().to_string(), "56");
    assert_eq!(record.price_currency.as_deref(), Some("THB"));
    assert_eq!(record.network_amount, Some(Amount::parse("1.57").unwrap()));
    assert_eq!(record.fee, Some(Amount::parse("0.0314").unwrap()));
    assert_eq!(record.charged, Some(Amount::parse("1.6014").unwrap()));
    assert_eq!(record.charged_currency.as_deref(), Some("USD"));
    assert_eq!(record.shop.as_deref(), Some("Invented Cafe"));
    assert_eq!(record.country.as_deref(), Some("THA"));
    assert_eq!(record.mcc.as_deref(), Some("5814"));
    assert_eq!(record.txn_id, "T-100");
    assert_eq!(record.order_no, "O-100");
    assert_eq!(record.status, Some(1));
    assert_eq!(record.lifecycle_id.as_deref(), Some("L-1"));
    assert_eq!(record.crypto_sold, Some(false));
    assert_eq!(record.coins_back_currency, None);
    assert_eq!(page.skipped, 0);
}

#[test]
fn an_authorisation_a_refund_and_a_decline_are_told_apart() {
    let mut authorisation = cleared();
    authorisation["side"] = json!(1);
    authorisation["txnId"] = json!(7001);
    let mut refund = cleared();
    refund["side"] = json!("5");
    refund["txnId"] = json!("T-refund");
    refund["cryptoBuy"] = json!(true);
    refund["cryptoBuyAmount"] = json!("1.5321");
    refund["cryptoBuyCurrency"] = json!("USDT");
    let mut declined = cleared();
    declined["tradeStatus"] = json!(2);
    declined["txnId"] = json!("T-declined");
    let page = records(&page_of(vec![authorisation, refund, declined], 3, 1));
    assert_eq!(page.items[0].side, CardSide::Authorisation);
    assert_eq!(page.items[0].txn_id, "7001");
    assert_eq!(page.items[1].side, CardSide::Refund);
    assert_eq!(
        page.items[1].coins_back,
        Some(Amount::parse("1.5321").unwrap())
    );
    assert_eq!(page.items[1].coins_back_currency.as_deref(), Some("USDT"));
    assert_eq!(page.items[2].trade_status, CardTradeStatus::Declined);
}

#[test]
fn a_zero_amount_card_check_and_scientific_zeros_parse() {
    let mut check = cleared();
    for key in ["paidAmount", "billAmount", "basicAmount"] {
        check[key] = json!("0E-18");
    }
    check["foreignTransactionFee"] = json!("0E-8");
    check["cryptoBuyAmount"] = json!("");
    check["merchName"] = json!("");
    let page = records(&page_of(vec![check], 1, 1));
    let record = &page.items[0];
    assert_eq!(page.skipped, 0);
    assert!(record.price.unwrap().is_zero());
    assert!(record.fee.unwrap().is_zero());
    assert_eq!(record.coins_back, None);
    assert_eq!(record.shop, None);
}

#[test]
fn an_empty_number_is_none() {
    let mut row = cleared();
    row["foreignTransactionFee"] = json!("");
    row.as_object_mut().unwrap().remove("billAmount");
    let page = records(&page_of(vec![row], 1, 1));
    assert_eq!(page.items[0].fee, None);
    assert_eq!(page.items[0].network_amount, None);
}

#[test]
fn an_unknown_side_or_status_never_fails_the_page() {
    let mut odd = cleared();
    odd["side"] = json!(9);
    odd["tradeStatus"] = json!(7);
    let page = records(&page_of(vec![odd], 1, 1));
    assert_eq!(page.items[0].side, CardSide::Other(9));
    assert_eq!(page.items[0].trade_status, CardTradeStatus::Other(7));
}

#[test]
fn a_malformed_record_is_counted_and_the_rest_survive() {
    let mut broken_number = cleared();
    broken_number["basicAmount"] = json!("12,5x");
    let mut no_id = cleared();
    no_id.as_object_mut().unwrap().remove("txnId");
    let page = records(&page_of(
        vec![cleared(), broken_number, no_id, json!("junk")],
        4,
        1,
    ));
    assert_eq!(page.items.len(), 1);
    assert_eq!(page.skipped, 3);
}

#[test]
fn an_empty_page_has_no_next_even_when_it_says_page_zero() {
    let page = records(&page_of(vec![], 0, 0));
    assert!(page.items.is_empty() && !page.has_next && page.skipped == 0);
}

#[test]
fn an_answer_of_another_shape_is_an_error_not_an_empty_card() {
    assert!(read_page(&json!({}), 1, parse_record).is_err());
    assert!(read_page(&json!({"list": [cleared()]}), 1, parse_record).is_err());
    let none = read_page(&json!({"data": null, "totalCount": 0}), 1, parse_record).unwrap();
    assert!(none.items.is_empty() && !none.has_next);
}

#[test]
fn the_next_page_exists_while_the_total_is_not_covered() {
    let rows = vec![cleared(); 2];
    assert!(
        read_page(&page_of(rows.clone(), 250, 1), 1, parse_record)
            .unwrap()
            .has_next
    );
    assert!(
        read_page(&page_of(rows.clone(), 250, 2), 2, parse_record)
            .unwrap()
            .has_next
    );
    assert!(
        !read_page(&page_of(rows.clone(), 250, 3), 3, parse_record)
            .unwrap()
            .has_next
    );
    let text_total = json!({"data": [cleared()], "totalCount": "101", "pageSize": "100"});
    assert!(read_page(&text_total, 1, parse_record).unwrap().has_next);
}

#[test]
fn personal_fields_are_not_kept_and_debug_shows_none_of_the_purchase() {
    let page = records(&page_of(vec![cleared()], 1, 1));
    let shown = format!("{:?}", page.items[0]);
    for secret in [
        "1234",
        "123456",
        "4242",
        "Invented Cafe",
        "T-100",
        "O-100",
        "56",
    ] {
        assert!(!shown.contains(secret), "{shown} shows {secret}");
    }
}

#[test]
fn points_join_a_purchase_and_spent_points_join_none() {
    let result = json!({"data": [
        {"bizTxnId": "T-100", "transactionId": "T-100", "createTime": 1_765_000_000_000_i64,
         "type": "1", "subType": "1", "side": "1", "point": 17},
        {"bizTxnId": "P-7", "transactionId": "", "createTime": "1765000000001",
         "type": "5", "subType": "3", "side": "2", "point": 1200},
        {"bizTxnId": "no points"}
    ], "totalCount": 3, "pageNo": 1, "pageSize": 3});
    let page = read_page(&result, 1, parse_point).unwrap();
    assert_eq!((page.items.len(), page.skipped), (2, 1));
    let earned = &page.items[0];
    assert_eq!(earned.purchase_txn_id.as_deref(), Some("T-100"));
    assert_eq!(earned.points, Amount::parse("17").unwrap());
    assert_eq!(earned.time_ms, 1_765_000_000_000);
    let spent = &page.items[1];
    assert_eq!(spent.purchase_txn_id, None);
    assert_eq!(
        (spent.kind, spent.sub_type, spent.side),
        (Some(5), Some(3), Some(2))
    );
}

#[test]
fn a_missing_permission_a_rate_limit_and_a_key_refusal_are_apart() {
    let outcome =
        |code: i64| card_result(envelope(json!({"retCode": code, "retMsg": "x"}))).unwrap_err();
    assert!(matches!(outcome(10005), CardReadError::NoCardAccess));
    assert!(matches!(outcome(10006), CardReadError::RateLimited));
    assert!(matches!(outcome(10003), CardReadError::KeyRejected(_)));
    assert!(matches!(
        outcome(10016),
        CardReadError::Failed(Error::Network(_))
    ));

    assert!(outcome(10006).retryable());
    assert!(outcome(10016).retryable());
    assert!(!outcome(10005).retryable());
    assert!(!outcome(10003).retryable());
    // For a caller that tells nothing apart: the rate limit is retried like the network.
    assert!(matches!(outcome(10006).into_error(), Error::Network(_)));
    assert_eq!(outcome(10005).into_error().code(), "EXCHANGE_KEY_REJECTED");
    let ok = card_result(envelope(
        json!({"retCode": 0, "retMsg": "OK", "result": {"data": []}}),
    ));
    assert!(ok.is_ok());
}

#[test]
fn the_shop_city_is_read_trimmed_and_kept_out_of_debug() {
    let page = records(&page_of(vec![cleared()], 1, 1));
    assert_eq!(page.items[0].city.as_deref(), Some("Invented City"));
    assert!(!format!("{:?}", page.items[0]).contains("Invented"));
    let mut without = cleared();
    without.as_object_mut().unwrap().remove("merchCity");
    assert_eq!(records(&page_of(vec![without], 1, 1)).items[0].city, None);
}
