//! `month [YYYY-MM]`: one compact answer an agent can analyse (spec
//! `vault-cli-use`, F3, F4). Every figure is one the app already computed for
//! its own screens; this module picks the parts, renames the categories and
//! lists what could not be read under `missing`. It adds, subtracts and
//! compares no amount (F1).
//!
//! Where each field comes from:
//!
//! | field | app command |
//! |---|---|
//! | `result` (income, spent, left, this month and the one before) | `get_month_balance` |
//! | `largest` (the month's biggest income and spending) | `get_month_balance` (`income_mark`, `spent_mark`) |
//! | `facts` (the app's own sentences as codes) | `get_report_overview` |
//! | `pace` (the running month against the same day of the last) | `get_month_pace` |
//! | `categories` (`spending`: the fixed and daily groups, each with its total, its biggest rows and how many more; `biggest`: the app's own top across groups; `savings`; `income`; `no_spending_yet`) | `get_report` kind `categories` |
//! | `plan` (planned against actual by group, what is still ahead) | `get_month_flow` |
//! | `limits_over` | `get_budget_status` |
//! | `personal_inflation` | `get_personal_inflation` |

use serde_json::{Value, json};

use crate::calls::Calls;
use crate::catalog::{Category, category_label};
use crate::error::CliError;
use crate::localtime::{self, Zone};
use crate::reading::{category_names, limit_row, part, upper};

/// Rows of one group shown unless the agent asks for more.
pub const DEFAULT_TOP: usize = 12;

/// How many months back the app averages the spending of finished months over.
const AVERAGE_WINDOW_MONTHS: u32 = 12;

fn is_zero(amount: &Value) -> bool {
    amount.as_str().is_some_and(|text| {
        text.chars()
            .all(|symbol| matches!(symbol, '0' | '.' | '-' | '+'))
    })
}

/// How the asked month sits against today.
fn relation(month: &str, today_month: &str) -> &'static str {
    match month.cmp(today_month) {
        std::cmp::Ordering::Less => "past",
        std::cmp::Ordering::Equal => "current",
        std::cmp::Ordering::Greater => "future",
    }
}

fn row_of<'rows>(rows: &'rows [Value], month: &str) -> Option<&'rows Value> {
    rows.iter().find(|row| row["month"] == month)
}

fn figures(row: &Value) -> Value {
    json!({ "income": row["income"], "spent": row["spent"], "left": row["left"] })
}

fn mark(mark: &Value, categories: &[Category]) -> Value {
    if mark.is_null() {
        return Value::Null;
    }
    json!({
        "amount": mark["amount"],
        "date": mark["date"],
        "category": category_label(categories, mark["category"].as_str().unwrap_or_default()),
    })
}

/// What the answer is about: the asked month and how it sits against today, in the app's zone.
struct Run<'calls, T: Calls> {
    calls: &'calls mut T,
    missing: Vec<Value>,
    readable: Option<Vec<String>>,
    month: String,
    before: String,
    running: bool,
    categories: Vec<Category>,
}

impl<T: Calls> Run<'_, T> {
    fn read(&mut self, label: &str, command: &str, args: &Value) -> Option<Value> {
        part(
            self.calls,
            &mut self.missing,
            &mut self.readable,
            label,
            command,
            args,
        )
    }

    fn result(&mut self, answer: &mut Value) -> Option<Value> {
        let (mut year, mut number) = localtime::parse_month(&self.month)?;
        for _ in 0..AVERAGE_WINDOW_MONTHS {
            (year, number) = localtime::previous_month(year, number);
        }
        let window_start = localtime::month_key(year, number);
        let balance = self.read(
            "result",
            "get_month_balance",
            &json!({ "filter": { "from": window_start, "to": self.month } }),
        )?;
        let rows = balance["rows"].as_array().cloned().unwrap_or_default();
        let this = row_of(&rows, &self.month).cloned().unwrap_or(Value::Null);
        let last = row_of(&rows, &self.before).cloned().unwrap_or(Value::Null);
        answer["currency"] = upper(&balance["currency"]);
        answer["result"] = json!({
            "this_month": figures(&this),
            "previous_month": figures(&last),
            "average_spent_per_finished_month": balance["average_spent"],
            "average_window_months": AVERAGE_WINDOW_MONTHS,
            "average_note": "the app's average over the finished months of this window, from the first month with any records on",
            "carried_in": this["carried_in"],
            "running": this["current"],
        });
        answer["largest"] = json!({
            "income": mark(&balance["income_mark"], &self.categories),
            "spending": mark(&balance["spent_mark"], &self.categories),
            "note": "the app names one biggest income and one biggest spending of the month; use `operations --month` for more",
        });
        Some(balance)
    }

    fn facts(&mut self, answer: &mut Value, balance: Option<&Value>) {
        let month = self.month.clone();
        let overview = self.read(
            "facts",
            "get_report_overview",
            &json!({ "filter": { "to": month } }),
        );
        if let Some(overview) = &overview {
            let flow = &overview["flow"];
            answer["has_data"] = flow["has_data"].clone();
            answer["facts"] = json!(
                flow["insights"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|insight| fact(insight, &self.categories, self.running))
                    .collect::<Vec<_>>()
            );
            if self.running {
                answer["facts_note"] = json!(
                    "the month is still running: totals against the whole month before say little, read `pace`"
                );
            }
        } else if let Some(balance) = balance {
            answer["has_data"] =
                json!(!balance["income_mark"].is_null() || !balance["spent_mark"].is_null());
        }
    }

    fn pace(&mut self, answer: &mut Value) {
        if !self.running {
            return;
        }
        let Some(pace) = self.read("pace", "get_month_pace", &json!({})) else {
            return;
        };
        match pace["month"].as_str() {
            Some(paced) if paced != self.month => {
                answer["pace_note"] = json!(format!(
                    "the app's pace is for {paced}, not for the asked month {}: not shown",
                    self.month
                ));
            }
            _ => answer["pace"] = pace_of(&pace),
        }
    }

    fn categories(&mut self, answer: &mut Value, top: usize) {
        let month = self.month.clone();
        if let Some(report) = self.read(
            "categories",
            "get_report",
            &json!({ "kind": "categories", "filter": { "from": month, "to": month } }),
        ) {
            answer["categories"] =
                category_rows(&report["categories"], &self.categories, top, self.running);
        }
    }

    fn plan(&mut self, answer: &mut Value) {
        let month = self.month.clone();
        if let Some(flow) = self.read("plan", "get_month_flow", &json!({ "month": month })) {
            answer["plan"] = plan_rows(&flow);
        }
    }

    fn limits(&mut self, answer: &mut Value) {
        if !self.running {
            answer["limits_over"] = Value::Null;
            answer["limits_note"] = json!("limits are measured for the running period only");
            return;
        }
        let Some(statuses) = self.read("limits", "get_budget_status", &json!({})) else {
            return;
        };
        let list = statuses.as_array().cloned().unwrap_or_default();
        let over: Vec<Value> = list
            .iter()
            .map(|status| limit_row(status, &self.categories))
            .filter(|row| row["over"] == true)
            .collect();
        answer["limits_over"] = json!(over);
        answer["limits_checked"] = json!(list.len());
    }

    fn inflation(&mut self, answer: &mut Value) {
        let month = self.month.clone();
        if let Some(inflation) = self.read(
            "personal inflation",
            "get_personal_inflation",
            &json!({ "input": { "month": month } }),
        ) {
            answer["personal_inflation"] = inflation_rows(&inflation);
        }
    }
}

fn fact(insight: &Value, categories: &[Category], running: bool) -> Option<Value> {
    let code = insight["code"].as_str()?;
    // A running month set against the whole month before always reads as «spent less».
    if running && matches!(code, "spent_up" | "spent_down" | "saved") {
        return None;
    }
    // The app measures it up to now, whatever month the overview is asked for.
    if !running && code == "lifestyle_creep" {
        return None;
    }
    let mut value = json!({ "code": code });
    for field in ["amount", "pct"] {
        if !insight[field].is_null() {
            value[field] = insight[field].clone();
        }
    }
    if let Some(subject) = insight["subject"].as_str() {
        value["subject"] = if matches!(code, "top_category" | "category_grew" | "category_shrank") {
            category_label(categories, subject)
        } else {
            json!(subject)
        };
    }
    Some(value)
}

/// One category row; a running month leaves out the change (a part against a whole month).
fn category_row(row: &Value, group: &str, categories: &[Category], running: bool) -> Value {
    let mut shown = json!({
        "category": category_label(categories, row["key"].as_str().unwrap_or_default()),
        "group": group,
        "total": row["total"],
        "share_of_group_pct": row["share"],
    });
    if !running {
        shown["change_pct"] = row["delta_pct"].clone();
    }
    shown
}

/// A group's rows, the biggest first as the app orders them, `top` shown and the rest counted.
fn group_rows(group: &str, total: &Value, rows: Vec<Value>, top: usize) -> Value {
    let more = rows.len().saturating_sub(top);
    json!({
        "group": group,
        "total": total,
        "rows": rows.into_iter().take(top).collect::<Vec<_>>(),
        "more": more,
    })
}

fn category_rows(report: &Value, categories: &[Category], top: usize, running: bool) -> Value {
    let mut spending = Vec::new();
    let mut other = Vec::new();
    let mut savings = Value::Null;
    let mut income = Vec::new();
    let mut silent = Vec::new();
    for block in report["groups"].as_array().into_iter().flatten() {
        let group = block["group"].as_str().unwrap_or("none");
        let mut rows = Vec::new();
        for row in block["rows"].as_array().into_iter().flatten() {
            if !row["parent"].is_null() {
                continue;
            }
            if is_zero(&row["total"]) {
                // Paid the month before, nothing yet: a rent not paid is as telling as one paid.
                if matches!(group, "fixed" | "daily") && !row["delta_pct"].is_null() {
                    let mut entry = json!({
                        "category": category_label(categories, row["key"].as_str().unwrap_or_default()),
                        "group": group,
                        "note": if running { "paid in the month before, nothing yet" } else { "spent the month before, nothing in this month" },
                    });
                    if !running {
                        entry["change_pct"] = row["delta_pct"].clone();
                    }
                    silent.push(entry);
                }
                continue;
            }
            rows.push(category_row(row, group, categories, running));
        }
        match group {
            "income" => income.extend(rows),
            "fixed" | "daily" => spending.push(group_rows(group, &block["total"], rows, top)),
            "savings" => savings = group_rows(group, &block["total"], rows, top),
            _ => other.push(group_rows(group, &block["total"], rows, top)),
        }
    }
    let biggest: Vec<Value> = report["top"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|row| {
            let mut shown = json!({
                "category": category_label(categories, row["key"].as_str().unwrap_or_default()),
                "total": row["total"],
            });
            if !running {
                shown["change_pct"] = row["delta_pct"].clone();
            }
            shown
        })
        .collect();
    let unpriced = &report["unpriced"];
    let mut answer = json!({
        "currency": upper(&report["meta"]["currency"]),
        "biggest": biggest,
        "biggest_note": "the app's own five biggest spending categories across all groups",
        "spending": spending,
        "savings": savings,
        "other": other,
        "income": income,
        "no_spending_yet": silent,
    });
    if running {
        answer["change_note"] = json!(
            "no change against the month before for a running month: a part of a month against a whole one; read `pace.growth`"
        );
    } else {
        answer["change_is_against"] = json!("the month before");
    }
    if unpriced["count"].as_u64().unwrap_or(0) > 0 {
        answer["unpriced"] = unpriced.clone();
    }
    answer
}

fn plan_rows(flow: &Value) -> Value {
    let groups: Vec<Value> = flow["groups"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|group| {
            json!({
                "group": group["kind"],
                "planned": group["planned"],
                "actual": group["actual"],
                "usual": group["usual"],
            })
        })
        .collect();
    let ahead: Vec<Value> = flow["groups"]
        .as_array()
        .into_iter()
        .flatten()
        .flat_map(|group| {
            group["rows"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(move |row| {
                    let status = row["status"].as_str()?;
                    matches!(status, "ahead" | "overdue").then(|| {
                        json!({
                            "group": group["kind"],
                            "name": row["name"],
                            "planned": row["planned"],
                            "day": row["day"],
                            "status": status,
                        })
                    })
                })
        })
        .collect();
    let mut plan = json!({
        "currency": upper(&flow["currency"]),
        "running": flow["running"],
        "days_elapsed": flow["days_elapsed"],
        "days_total": flow["days_total"],
        "groups": groups,
        "free": flow["free"],
        "ahead": ahead,
        "usual_months": flow["usual_months"],
    });
    if flow["skipped_no_rate"].as_u64().unwrap_or(0) > 0 {
        plan["skipped_no_rate"] = flow["skipped_no_rate"].clone();
        plan["skipped_note"] = json!(
            "payments left out of the plan for want of an exchange rate: the plan figures are incomplete by them"
        );
    }
    plan
}

fn pace_of(pace: &Value) -> Value {
    let compared = |comparison: &Value| json!({ "value": comparison["value"], "same_day_last_month": comparison["base"] });
    json!({
        "month": pace["month"],
        "day": pace["day"],
        "days": pace["days"],
        "income": compared(&pace["income"]),
        "spent": compared(&pace["spent"]),
        "saved": compared(&pace["saved"]),
        "forecast_spent": pace["forecast_spent"],
        "spend_plan_to_date": pace["spend_plan_to_date"],
        "growth": pace["growth"],
    })
}

fn inflation_rows(inflation: &Value) -> Value {
    let rows: Vec<Value> = inflation["currencies"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|currency| {
            let figure = currency.get("figure").filter(|figure| !figure.is_null())?;
            Some(json!({
                "currency": upper(&currency["currency"]),
                "change_pct": figure["change_pct"],
                "span_months": figure["span_months"],
                "first_month": figure["first_month"],
                "last_month": figure["last_month"],
                "products_counted": figure["products_counted"],
                "covered_pct": figure["covered_pct"],
                "official_yearly": currency["official"],
            }))
        })
        .collect();
    if rows.is_empty() {
        json!({ "available": false, "products_needed": inflation["products_needed"] })
    } else {
        json!({
            "available": true,
            "currencies": rows,
            "note": "`change_pct` is the personal change over `span_months` months; `official_yearly` is the official figure over a whole year: the two periods differ unless `span_months` is 12",
        })
    }
}

pub fn month(calls: &mut impl Calls, asked: Option<&str>, top: usize) -> Result<Value, CliError> {
    let zone: Zone = calls.zone();
    let today = zone.today();
    let today_month = today[..7].to_owned();
    let month = asked.map_or_else(|| today_month.clone(), str::to_owned);
    let (year, number) = localtime::parse_month(&month).ok_or_else(|| {
        CliError::new(
            "BAD_ARGS",
            format!("`{month}` is not a month: use YYYY-MM, for example {today_month}"),
        )
    })?;
    let (before_year, before_number) = localtime::previous_month(year, number);
    let before = localtime::month_key(before_year, before_number);
    let relation = relation(&month, &today_month);
    let mut answer = json!({
        "month": month,
        "previous_month": before,
        "relation": relation,
        "today": today,
        "time_zone": zone.to_json(),
        "months_counted_by": "the operation's period (an operation of one month paid in another counts in its period); `operations --month` counts by the money date unless --by-period",
    });
    let mut missing = Vec::new();
    let mut readable = None;
    let categories = category_names(calls, &mut missing, &mut readable);
    let mut run = Run {
        calls,
        missing,
        readable,
        month,
        before,
        running: relation == "current",
        categories,
    };
    let balance = run.result(&mut answer);
    run.facts(&mut answer, balance.as_ref());
    run.pace(&mut answer);
    run.categories(&mut answer, top);
    run.plan(&mut answer);
    run.limits(&mut answer);
    run.inflation(&mut answer);
    answer["missing"] = json!(run.missing);
    if !calls.readable_areas().iter().any(|area| area == "crypto") {
        answer["totals_note"] = json!(
            "the totals are the app's own and may count card purchases of the crypto module, which this agent has no right to read: they are in the sums, not in the lists (`operations` shows none of them; a purchase without a category sits under «no category»). Say so when you quote a total"
        );
    }
    Ok(answer)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::calls::fake::Script;

    fn balance(month: &str, before: &str) -> Value {
        json!({ "currency": "usd", "average_spent": "1117.30", "rows": [
            { "month": before, "income": "1570.00", "spent": "1117.30", "left": "452.70", "carried_in": "0", "current": false },
            { "month": month, "income": "1610.00", "spent": "516.00", "left": "1094.00", "carried_in": "0", "current": true },
        ], "income_mark": { "amount": "1610.00", "category": "salary", "date": "2026-12-05" },
           "spent_mark": { "amount": "73.90", "category": "clothing", "date": "2026-12-15" } })
    }

    fn full(month: &str, before: &str) -> Script {
        Script::default()
            .answer("list_categories", json!([]))
            .answer("get_month_balance", balance(month, before))
            .answer("get_report_overview", json!({ "flow": { "has_data": true, "insights": [
                { "code": "saved", "amount": "1094.00", "pct": "68.0", "subject": null },
                { "code": "spent_down", "amount": null, "pct": "53.8", "subject": null },
                { "code": "top_category", "amount": "186.10", "pct": "36.1", "subject": "groceries" } ] } }))
            .answer("get_month_pace", json!({ "day": 16, "days": 31,
                "income": { "value": "1610.00", "base": "1570.00" }, "spent": { "value": "516.00", "base": "600.00" },
                "saved": { "value": "1094.00", "base": "970.00" }, "forecast_spent": "900", "spend_plan_to_date": null, "growth": [] }))
            .answer("get_report", json!({ "categories": { "meta": { "currency": "usd" }, "unpriced": { "count": 0 }, "groups": [
                { "group": "income", "total": "1610.00", "rows": [{ "key": "salary", "parent": null, "total": "1610.00", "share": "100", "delta_pct": "2.5" }] },
                { "group": "daily", "total": "429.30", "rows": [
                    { "key": "groceries", "parent": null, "total": "186.10", "share": "43.3", "delta_pct": "-30.0" },
                    { "key": "taxi", "parent": null, "total": "0", "share": "0", "delta_pct": "-100" },
                    { "key": "water", "parent": "groceries", "total": "5", "share": "1", "delta_pct": null } ] } ] } }))
            .answer("get_month_flow", json!({ "currency": "usd", "running": true, "days_elapsed": 16, "days_total": 31, "usual_months": 6,
                "free": { "left": "933.00" }, "groups": [
                { "kind": "fixed", "planned": "545.90", "actual": "86.70", "usual": "545.90", "rows": [
                    { "name": "rent", "planned": "400", "day": 20, "status": "ahead" },
                    { "name": "internet", "planned": "9", "day": 3, "status": "done" } ] } ] }))
            .answer("get_budget_status", json!([
                { "budget": { "target": { "category": "groceries" }, "limit": "100", "currency": "usd" }, "spent": "130", "remaining": "-30" },
                { "budget": { "target": "total", "limit": "900", "currency": "usd" }, "spent": "10", "remaining": "890" } ]))
            .answer("get_personal_inflation", json!({ "products_needed": 3, "currencies": [] }))
    }

    #[test]
    fn a_full_running_month_carries_every_part_and_nothing_is_missing() {
        let today = Zone::os().today();
        let month = today[..7].to_owned();
        let mut script = full(&month, "2026-11");
        let answer = super::month(&mut script, None, DEFAULT_TOP).unwrap();
        assert_eq!(answer["relation"], "current");
        assert_eq!(answer["missing"], json!([]));
        assert_eq!(
            answer["result"]["this_month"]["spent"], "516.00",
            "figures stay the app's strings"
        );
        assert_eq!(
            answer["largest"]["spending"]["category"]["name_ru"],
            "Одежда"
        );
        let codes: Vec<&str> = answer["facts"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|fact| fact["code"].as_str())
            .collect();
        assert_eq!(
            codes,
            ["top_category"],
            "a running month drops the whole-month comparisons"
        );
        assert_eq!(answer["pace"]["spent"]["same_day_last_month"], "600.00");
        let daily = &answer["categories"]["spending"][0];
        assert_eq!(daily["group"], "daily");
        assert_eq!(
            daily["rows"].as_array().unwrap().len(),
            1,
            "no zero row, no subcategory"
        );
        assert!(
            daily["rows"][0].get("change_pct").is_none(),
            "a running month has no change against the whole month before"
        );
        assert_eq!(
            answer["categories"]["no_spending_yet"][0]["note"],
            "paid in the month before, nothing yet"
        );
        assert_eq!(answer["plan"]["ahead"][0]["name"], "rent");
        assert_eq!(answer["limits_over"].as_array().unwrap().len(), 1);
        assert_eq!(answer["limits_checked"], 2);
        assert_eq!(answer["personal_inflation"]["available"], false);
    }

    #[test]
    fn a_past_month_has_no_pace_and_no_limits_and_keeps_its_comparisons() {
        let mut script = full("2026-11", "2026-10");
        let answer = super::month(&mut script, Some("2026-11"), 5).unwrap();
        assert_eq!(answer["relation"], "past");
        assert!(answer.get("pace").is_none());
        assert!(answer["limits_over"].is_null());
        let called: Vec<&str> = script.calls.iter().map(|(name, _)| name.as_str()).collect();
        assert!(!called.contains(&"get_month_pace") && !called.contains(&"get_budget_status"));
        assert_eq!(answer["facts"].as_array().unwrap().len(), 3);
        assert_eq!(answer["result"]["previous_month"]["income"], "1570.00");
    }

    #[test]
    fn an_empty_and_a_future_month_say_so() {
        let mut script = Script::default()
            .answer("list_categories", json!([]))
            .answer("get_month_balance", json!({ "currency": "usd", "average_spent": "0", "rows": [
                { "month": "2020-01", "income": "0", "spent": "0", "left": "0", "carried_in": "0", "current": false } ], "income_mark": null, "spent_mark": null }))
            .answer("get_report_overview", json!({ "flow": { "has_data": false, "insights": [] } }));
        let answer = super::month(&mut script, Some("2020-01"), 5).unwrap();
        assert_eq!(answer["has_data"], false);
        assert_eq!(
            answer["result"]["previous_month"],
            json!({ "income": null, "spent": null, "left": null })
        );
        assert!(answer["largest"]["income"].is_null());
        let future = super::month(&mut script, Some("2999-01"), 5).unwrap();
        assert_eq!(future["relation"], "future");
    }

    #[test]
    fn what_the_agent_may_not_read_is_named_and_the_rest_still_comes() {
        let today = Zone::os().today();
        let month = today[..7].to_owned();
        let mut script = full(&month, "2026-11")
            .refuse("get_report", "AGENT_FORBIDDEN")
            .refuse("get_month_flow", "AGENT_FORBIDDEN");
        script.readable = vec!["reports".into(), "planning".into(), "operations".into()];
        let answer = super::month(&mut script, None, 5).unwrap();
        assert!(answer.get("categories").is_none());
        assert!(answer.get("plan").is_none());
        assert_eq!(answer["result"]["this_month"]["income"], "1610.00");
        let missing = answer["missing"].as_array().unwrap();
        assert_eq!(missing.len(), 2);
        assert_eq!(
            missing[0],
            json!({ "part": "categories", "command": "get_report", "reason": "no read right", "switch_on": ["contacts"] })
        );
        assert_eq!(missing[1]["switch_on"], json!(["contacts"]));
    }

    #[test]
    fn a_part_that_failed_is_named_with_its_error() {
        let mut script = full("2026-11", "2026-10").refuse("get_month_balance", "INTERNAL");
        let answer = super::month(&mut script, Some("2026-11"), 5).unwrap();
        assert_eq!(answer["missing"][0]["error"]["code"], "INTERNAL");
        assert!(answer.get("result").is_none());
    }

    #[test]
    fn a_bad_month_is_bad_args() {
        let mut script = Script::default();
        for bad in ["2026-13", "12-2026", "dec", "2026-1"] {
            assert_eq!(
                super::month(&mut script, Some(bad), 5).unwrap_err().code,
                "BAD_ARGS",
                "{bad}"
            );
        }
        assert!(
            script.calls.is_empty(),
            "nothing is asked of the app for a bad month"
        );
    }

    #[test]
    fn spending_is_fixed_and_daily_savings_stand_apart_and_the_apps_top_is_kept() {
        let mut script = full("2026-11", "2026-10").answer("get_report", json!({ "categories": {
            "meta": { "currency": "usd" }, "unpriced": { "count": 0 },
            "top": [{ "key": "rent", "total": "900", "delta_pct": "0" }],
            "groups": [
                { "group": "fixed", "total": "1000", "rows": [
                    { "key": "rent", "parent": null, "total": "900", "share": "90", "delta_pct": "0" },
                    { "key": "internet", "parent": null, "total": "60", "share": "6", "delta_pct": "0" },
                    { "key": "phone", "parent": null, "total": "40", "share": "4", "delta_pct": "0" } ] },
                { "group": "daily", "total": "300", "rows": [
                    { "key": "groceries", "parent": null, "total": "300", "share": "100", "delta_pct": "5" } ] },
                { "group": "savings", "total": "200", "rows": [
                    { "key": "fund", "parent": null, "total": "0", "share": "0", "delta_pct": "-100" },
                    { "key": "goal", "parent": null, "total": "200", "share": "100", "delta_pct": "10" } ] } ] } }));
        let answer = super::month(&mut script, Some("2026-11"), 2).unwrap();
        let spending = answer["categories"]["spending"].as_array().unwrap();
        let groups: Vec<&str> = spending
            .iter()
            .filter_map(|block| block["group"].as_str())
            .collect();
        assert_eq!(groups, ["fixed", "daily"], "savings is not spending");
        assert_eq!(
            spending[0]["rows"].as_array().unwrap().len(),
            2,
            "a limit per group"
        );
        assert_eq!(spending[0]["more"], 1, "the rest is counted per group");
        assert_eq!(spending[1]["more"], 0);
        assert_eq!(
            answer["categories"]["savings"]["rows"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            answer["categories"]["no_spending_yet"],
            json!([]),
            "a saving not made is not an unpaid bill"
        );
        assert_eq!(
            answer["categories"]["biggest"][0]["category"]["key"],
            "rent"
        );
        assert_eq!(
            spending[0]["rows"][0]["change_pct"], "0",
            "a past month keeps its change"
        );
    }

    #[test]
    fn a_pace_of_another_month_is_not_shown_and_the_creep_is_for_the_current_month_only() {
        let today = Zone::os().today();
        let month = today[..7].to_owned();
        let mut script = full(&month, "2026-11").answer("get_month_pace", json!({ "month": "1999-01", "day": 3, "days": 31,
            "income": { "value": "1", "base": "1" }, "spent": { "value": "1", "base": "1" }, "saved": { "value": "1", "base": "1" },
            "forecast_spent": "1", "spend_plan_to_date": null, "growth": [] }));
        let answer = super::month(&mut script, None, 5).unwrap();
        assert!(answer.get("pace").is_none());
        assert!(answer["pace_note"].as_str().unwrap().contains("1999-01"));
        let creep = json!({ "flow": { "has_data": true, "insights": [ { "code": "lifestyle_creep", "amount": null, "pct": "40", "subject": "year" } ] } });
        let mut past = full("2026-11", "2026-10").answer("get_report_overview", creep.clone());
        assert_eq!(
            super::month(&mut past, Some("2026-11"), 5).unwrap()["facts"],
            json!([])
        );
        let mut running = full(&month, "2026-11").answer("get_report_overview", creep);
        assert_eq!(
            super::month(&mut running, None, 5).unwrap()["facts"][0]["code"],
            "lifestyle_creep"
        );
    }

    #[test]
    fn labels_carry_their_period_and_the_average_asks_a_year() {
        let mut script = full("2026-11", "2026-10").answer("get_personal_inflation", json!({ "products_needed": 3, "currencies": [
            { "currency": "usd", "official": "3.1", "figure": { "first_month": "2026-01", "last_month": "2026-11", "span_months": 10,
                "change_pct": "4.2", "products_counted": 5, "covered_pct": "60" } } ] }));
        let answer = super::month(&mut script, Some("2026-11"), 5).unwrap();
        let row = &answer["personal_inflation"]["currencies"][0];
        assert_eq!(
            (
                row["span_months"].clone(),
                row["official_yearly"].clone(),
                row["currency"].clone()
            ),
            (json!(10), json!("3.1"), json!("USD"))
        );
        assert!(
            answer["personal_inflation"]["note"]
                .as_str()
                .unwrap()
                .contains("differ")
        );
        let asked = script
            .calls
            .iter()
            .find(|(name, _)| name == "get_month_balance")
            .unwrap();
        assert_eq!(asked.1["filter"]["from"], "2025-11", "twelve months back");
        assert_eq!(answer["result"]["average_window_months"], 12);
    }

    #[test]
    fn the_plan_passes_on_what_the_app_left_out_for_want_of_a_rate() {
        let mut script = full("2026-11", "2026-10").answer(
            "get_month_flow",
            json!({ "currency": "usd", "running": false, "days_elapsed": 30, "days_total": 30,
            "usual_months": 3, "free": {}, "groups": [], "skipped_no_rate": 2 }),
        );
        let answer = super::month(&mut script, Some("2026-11"), 5).unwrap();
        assert_eq!(answer["plan"]["skipped_no_rate"], 2);
    }

    #[test]
    fn a_name_list_that_cannot_be_read_is_named_in_missing() {
        let mut script = full("2026-11", "2026-10").refuse("list_categories", "AGENT_FORBIDDEN");
        script.readable = vec!["reports".into()];
        let answer = super::month(&mut script, Some("2026-11"), 5).unwrap();
        assert_eq!(answer["missing"][0]["part"], "category names");
        assert_eq!(answer["missing"][0]["switch_on"], json!(["operations"]));
    }

    #[test]
    fn calls_after_a_broken_connection_become_missing_parts() {
        let mut script = full("2026-11", "2026-10")
            .refuse("get_month_flow", "CONNECTION_BROKEN")
            .refuse("get_budget_status", "CONNECTION_BROKEN");
        let answer = super::month(&mut script, Some("2026-11"), 5).unwrap();
        assert_eq!(answer["missing"][0]["error"]["code"], "CONNECTION_BROKEN");
        assert!(answer.get("plan").is_none());
    }
}
