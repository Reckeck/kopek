use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use super::*;

const NOW: i64 = 1_765_000_000;
const DAY: i64 = 86_400;
const KEY: &str = "testkey";
const SECRET: &str = "0123456789abcdef0123456789abcdef";

/// A request the stub saw: method, path, and the query or body.
#[derive(Debug, Clone)]
struct Seen {
    path: String,
    detail: String,
}

type Log = Arc<Mutex<Vec<Seen>>>;

/// A local server that answers every request with what `answer` says for it.
async fn stub(
    answer: impl Fn(&Seen, usize) -> Value + Send + Sync + 'static,
) -> (&'static str, Log) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base: &'static str = Box::leak(format!("http://{}", listener.local_addr().unwrap()).into());
    let log: Log = Arc::default();
    let seen_log = log.clone();
    tokio::spawn(async move {
        loop {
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
                if read == 0 {
                    break;
                }
            }
            let text = String::from_utf8_lossy(&seen).into_owned();
            let (head, body) = text.split_once("\r\n\r\n").unwrap_or((&text, ""));
            let target = head.split_whitespace().nth(1).unwrap_or("");
            let (path, query) = target.split_once('?').unwrap_or((target, ""));
            let request = Seen {
                path: path.to_owned(),
                detail: format!("{query}{body}"),
            };
            let count = {
                let mut all = seen_log.lock().unwrap();
                all.push(request.clone());
                all.iter()
                    .filter(|other| other.path == request.path)
                    .count()
            };
            let reply = answer(&request, count).to_string();
            let response = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",
                reply.len()
            );
            let _ = stream.write_all(response.as_bytes()).await;
        }
    });
    (base, log)
}

fn ok(result: Value) -> Value {
    json!({"retCode": 0, "retMsg": "OK", "result": result})
}

fn fail(code: i64) -> Value {
    json!({"retCode": code, "retMsg": "invented refusal"})
}

fn quick() -> Pacing {
    Pacing {
        gap: Duration::from_millis(1),
        first_wait: Duration::from_millis(2),
        max_wait: Duration::from_millis(8),
        budget: Duration::from_secs(5),
    }
}

fn plan(card_known: bool) -> HistoryPlan {
    HistoryPlan {
        from_secs: NOW - 2 * DAY,
        full_from_secs: NOW - 20 * DAY,
        card_known,
        to_secs: NOW,
    }
}

fn funding_row(cursor: &str, at: i64) -> Value {
    json!({"currency": "USDT", "ioDirection": "I", "txnAmt": "1.5", "createTime": at.to_string(),
        "showBusiType": "k", "currcCursor": cursor})
}

fn card_record(txn: &str, side: i64, at: i64) -> Value {
    json!({"txnId": txn, "orderNo": "o", "side": side, "tradeStatus": 1,
        "txnCreate": (at * 1000).to_string(), "paidAmount": "1", "billAmount": "1",
        "foreignTransactionFee": "0.02", "basicAmount": "1.02"})
}

fn card_page(rows: Vec<Value>, total: i64) -> Value {
    ok(json!({"data": rows, "totalCount": total, "pageNo": 1, "pageSize": 100}))
}

fn transfer(id: &str, at_secs: i64) -> Value {
    json!({"transferId": id, "coin": "USDT", "amount": "2", "fromAccountType": "FUND",
        "toAccountType": "UNIFIED", "timestamp": (at_secs * 1000).to_string(), "status": "SUCCESS"})
}

async fn read_with(base: &'static str, plan: HistoryPlan) -> Result<HistoryPass, CardReadError> {
    let client = BybitClient::new(base);
    HistoryReader::new(&client, KEY, SECRET, quick())
        .read(plan)
        .await
}

fn count(log: &Log, path: &str) -> usize {
    log.lock()
        .unwrap()
        .iter()
        .filter(|seen| seen.path == path)
        .count()
}

const FUNDING: &str = "/v5/asset/fundinghistory";
const TRANSFERS: &str = "/v5/asset/transfer/query-inter-transfer-list";
const RECORDS: &str = "/v5/card/transaction/query-asset-records";
const POINTS: &str = "/v5/card/reward/points/records";

/// An answer for every path that has nothing to say.
fn nothing(seen: &Seen) -> Value {
    match seen.path.as_str() {
        FUNDING | TRANSFERS => ok(json!({"list": [], "nextPageCursor": ""})),
        RECORDS | POINTS => card_page(vec![], 0),
        _ => fail(10001),
    }
}

#[test]
fn the_windows_cover_the_span_newest_first_each_under_a_week() {
    for (from, to) in [
        (0, 1),
        (0, 600_000),
        (100, 100 + 30 * DAY),
        (5, 6 * DAY + 5),
    ] {
        let windows = weekly_windows(from, to);
        assert!(
            windows
                .iter()
                .all(|(start, end)| end > start && end - start < 7 * DAY)
        );
        assert_eq!(windows[0].1, to);
        assert!(windows.last().unwrap().0 <= from);
        for pair in windows.windows(2) {
            assert!(pair[1].1 < pair[0].0, "no overlap");
            assert!(
                pair[1].1 + 1 >= pair[0].0 - 1,
                "no gap beyond the boundary second"
            );
        }
    }
    assert_eq!(weekly_windows(10, 10), vec![(10, 11)]);
}

#[test]
fn a_page_wholly_before_the_floor_ends_a_list_and_none_does_without_one() {
    assert!(reaches_floor([5, 4].into_iter(), Some(10)));
    assert!(!reaches_floor([5, 11].into_iter(), Some(10)));
    assert!(!reaches_floor(std::iter::empty(), Some(10)));
    assert!(!reaches_floor([1].into_iter(), None));
}

#[test]
fn a_movement_after_the_end_of_the_read_is_told_by_its_time() {
    let row = |at: i64| FundingRow {
        currency: "USDT".into(),
        direction: kopek_model::FundingDirection::In,
        amount: kopek_base::Amount::parse("1").unwrap(),
        time_secs: at,
        kind: "k".into(),
        kind_name: None,
        cursor_id: format!("c-{at}"),
    };
    assert!(!moved_after(&[row(NOW - 5), row(NOW)], NOW));
    assert!(!moved_after(&[], NOW));
    assert!(moved_after(&[row(NOW), row(NOW + 1)], NOW));
}

#[tokio::test]
async fn a_rate_limit_is_waited_out_and_the_pass_then_succeeds() {
    let (base, log) = stub(|seen, count| match seen.path.as_str() {
        FUNDING if count <= 2 => fail(10006),
        FUNDING => ok(json!({"list": [funding_row("c-1", NOW - 100)], "nextPageCursor": ""})),
        _ => nothing(seen),
    })
    .await;
    let pass = read_with(base, plan(true)).await.unwrap();
    assert_eq!(pass.funding.len(), 1);
    assert!(count(&log, FUNDING) >= 3, "asked again after each refusal");
}

#[tokio::test]
async fn a_rate_limit_that_never_lifts_ends_the_pass_within_its_time_cap() {
    let (base, _) = stub(|seen, _| match seen.path.as_str() {
        FUNDING => fail(10006),
        _ => nothing(seen),
    })
    .await;
    let client = BybitClient::new(base);
    let pacing = Pacing {
        budget: Duration::from_millis(60),
        ..quick()
    };
    let started = Instant::now();
    let outcome = HistoryReader::new(&client, KEY, SECRET, pacing)
        .read(plan(true))
        .await;
    assert!(matches!(outcome, Err(CardReadError::RateLimited)));
    assert!(started.elapsed() < Duration::from_secs(2));
}

#[tokio::test]
async fn a_page_that_fails_in_the_middle_gives_no_pass_at_all() {
    let (base, _) = stub(|seen, count| match seen.path.as_str() {
        FUNDING if seen.detail.contains("cursor=") => fail(10001),
        FUNDING => ok(json!({"list": [funding_row("c-1", NOW - 100)], "nextPageCursor": "next"})),
        _ => {
            let _ = count;
            nothing(seen)
        }
    })
    .await;
    let outcome = read_with(base, plan(true)).await;
    assert!(
        matches!(outcome, Err(CardReadError::Failed(_))),
        "{outcome:?}"
    );
}

#[tokio::test]
async fn the_own_moves_cover_every_window_and_every_page_of_it() {
    let (base, log) = stub(|seen, _| match seen.path.as_str() {
        TRANSFERS if seen.detail.contains("cursor=more") => {
            ok(json!({"list": [transfer("t-2", NOW - 40)], "nextPageCursor": ""}))
        }
        TRANSFERS
            if seen
                .detail
                .contains(&format!("endTime={}", NOW * 1000 + 999)) =>
        {
            ok(json!({"list": [transfer("t-1", NOW - 30)], "nextPageCursor": "more"}))
        }
        TRANSFERS => ok(json!({"list": [transfer("t-3", NOW - 10 * DAY)], "nextPageCursor": ""})),
        _ => nothing(seen),
    })
    .await;
    let mut wide = plan(true);
    wide.from_secs = NOW - 10 * DAY - 100;
    let pass = read_with(base, wide).await.unwrap();
    let mut ids: Vec<_> = pass
        .own_transfers
        .iter()
        .map(|item| item.transfer_id.as_str())
        .collect();
    ids.sort_unstable();
    assert_eq!(ids, ["t-1", "t-2", "t-3"]);
    assert_eq!(
        count(&log, TRANSFERS),
        3,
        "two windows, one of them in two pages"
    );
    assert_eq!(count(&log, FUNDING), 2, "the same windows");
}

#[tokio::test]
async fn a_key_without_card_access_still_reads_funding_and_says_so() {
    let (base, _) = stub(|seen, _| match seen.path.as_str() {
        RECORDS | POINTS => fail(10005),
        FUNDING => ok(json!({"list": [funding_row("c-1", NOW - 100)], "nextPageCursor": ""})),
        _ => nothing(seen),
    })
    .await;
    let pass = read_with(base, plan(false)).await.unwrap();
    assert!(!pass.card_access);
    assert!(pass.authorised.is_empty() && pass.cleared.is_empty() && pass.points.is_empty());
    assert_eq!(pass.funding.len(), 1);
    assert_eq!(
        pass.from_secs,
        NOW - 2 * DAY,
        "no card, so only the window is read again"
    );
}

#[tokio::test]
async fn a_card_that_was_not_known_reads_the_whole_history_once_it_can_be_read() {
    let (base, log) = stub(|seen, _| match seen.path.as_str() {
        RECORDS => card_page(vec![card_record("t-1", 3, NOW - DAY)], 1),
        _ => nothing(seen),
    })
    .await;
    let pass = read_with(base, plan(false)).await.unwrap();
    assert!(pass.card_access);
    assert_eq!(pass.cleared.len(), 1);
    assert_eq!(pass.from_secs, NOW - 20 * DAY);
    assert!(count(&log, FUNDING) >= 3, "twenty days are three windows");

    let (base, log) = stub(|seen, _| nothing(seen)).await;
    let pass = read_with(base, plan(true)).await.unwrap();
    assert_eq!(pass.from_secs, NOW - 2 * DAY);
    assert_eq!(count(&log, FUNDING), 1);
}

#[tokio::test]
async fn a_known_card_stops_paging_once_a_page_lies_before_the_window() {
    let old = NOW - 40 * DAY;
    let (base, log) = stub(move |seen, _| match seen.path.as_str() {
        RECORDS => card_page(vec![card_record("t-1", 3, old)], 500),
        POINTS => card_page(vec![], 0),
        _ => nothing(seen),
    })
    .await;
    read_with(base, plan(true)).await.unwrap();
    assert_eq!(
        count(&log, RECORDS),
        2,
        "one page of each list, not five hundred"
    );

    let (base, log) = stub(move |seen, count| match seen.path.as_str() {
        RECORDS if count <= 4 => card_page(vec![card_record(&format!("t-{count}"), 3, old)], 500),
        RECORDS => card_page(vec![], 0),
        _ => nothing(seen),
    })
    .await;
    let pass = read_with(base, plan(false)).await.unwrap();
    assert_eq!(
        pass.authorised.len(),
        4,
        "without a known card every page is read"
    );
    assert!(count(&log, RECORDS) > 4);
}

#[tokio::test]
async fn balances_that_miss_an_account_say_so_after_trying_again() {
    let (base, log) = stub(|seen, _| match seen.path.as_str() {
        "/v5/account/wallet-balance" => ok(json!({"list": [{"coin": [
            {"coin": "USDT", "walletBalance": "5"}]}]})),
        "/v5/asset/transfer/query-account-coins-balance" => fail(10006),
        "/v5/earn/position" => ok(json!({"list": []})),
        _ => fail(10001),
    })
    .await;
    let client = BybitClient::new(base);
    let read = HistoryReader::new(&client, KEY, SECRET, quick())
        .balances()
        .await
        .unwrap();
    assert!(!read.complete);
    assert_eq!(read.accounts.len(), 3);
    assert!(
        count(&log, "/v5/account/wallet-balance") >= 2,
        "asked again"
    );

    let (base, _) = stub(|seen, _| match seen.path.as_str() {
        "/v5/account/wallet-balance" => ok(json!({"list": [{"coin": []}]})),
        "/v5/asset/transfer/query-account-coins-balance" => ok(json!({"balance": []})),
        _ => ok(json!({"list": []})),
    })
    .await;
    let client = BybitClient::new(base);
    let read = HistoryReader::new(&client, KEY, SECRET, quick())
        .balances()
        .await
        .unwrap();
    assert!(read.complete);
}

#[tokio::test]
async fn a_balance_refused_for_rights_is_not_asked_again() {
    let (base, log) = stub(|seen, _| match seen.path.as_str() {
        "/v5/account/wallet-balance" => ok(json!({"list": [{"coin": []}]})),
        "/v5/asset/transfer/query-account-coins-balance" => ok(json!({"balance": []})),
        "/v5/earn/position" => fail(10005),
        _ => fail(10001),
    })
    .await;
    let client = BybitClient::new(base);
    let read = HistoryReader::new(&client, KEY, SECRET, quick())
        .balances()
        .await
        .unwrap();
    assert!(!read.complete && !read.rate_limited);
    assert_eq!(count(&log, "/v5/account/wallet-balance"), 1);
}
