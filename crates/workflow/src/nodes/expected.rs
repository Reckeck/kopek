//! The actions of planned and in-transit money (T114): they ask the host (`apply_expected`) and hand the item on.

use chrono::Duration;
use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_model::{AccountRef, ExpectedItem, ExpectedKind, ExpectedState};

use crate::catalog::NodeDef;
use crate::exec::{Executor, Fault, Step};
use crate::graph::Node;
use crate::host::ExpectedOp;
use crate::types::WfValue;

fn store_of(value: &WfValue) -> Option<String> {
    match value {
        WfValue::Account(AccountRef::Store(id)) => Some(id.clone()),
        _ => None,
    }
}

impl Executor<'_> {
    fn day_after(&self, now: i64, days: i64) -> String {
        let today = Calendar::new(&self.ctx.zone).date_of(now);
        (today + Duration::days(days.max(0)))
            .format("%Y-%m-%d")
            .to_string()
    }

    fn days_param(&self, node: &Node, name: &str) -> Result<i64, Fault> {
        let value = self.number_param(node, name).map_err(Fault::Error)?;
        Ok(value
            .and_then(|days| days.0.trunc().to_string().parse::<i64>().ok())
            .unwrap_or(0))
    }

    fn account(&mut self, node: &Node, name: &str) -> Result<String, Fault> {
        let value = self.input(node, name).map_err(Fault::Error)?;
        store_of(&value).ok_or_else(|| Fault::Error(format!("choose «{name}»")))
    }

    fn item_id(&mut self, node: &Node) -> Result<String, Fault> {
        let id = self.input(node, "item").map_err(Fault::Error)?.as_text();
        if id.trim().is_empty() {
            return Err(Fault::Error("wire the expected item".into()));
        }
        Ok(id)
    }

    fn create_op(&mut self, node: &Node, now: i64) -> Result<ExpectedOp, Fault> {
        let (amount, currency) = match self.input(node, "amount").map_err(Fault::Error)? {
            WfValue::Money { amount, currency } => (amount, currency),
            _ => return Err(Fault::Error("wire the amount".into())),
        };
        if amount <= Amount::ZERO {
            return Err(Fault::Error("the amount must be above zero".into()));
        }
        let asset = self.host.wf_asset(&currency);
        let to_store_id = self.account(node, "to")?;
        if node.kind == "action.plan_transfer" {
            let from = self.account(node, "from")?;
            let day = self.day_after(now, self.days_param(node, "in_days")?);
            return Ok(ExpectedOp::Create {
                kind: ExpectedKind::Transfer,
                from: Some(AccountRef::Store(from)),
                to_store_id,
                asset,
                amount,
                earliest: day.clone(),
                latest: day,
                state: ExpectedState::Planned,
                reserve: self.bool_param(node, "reserve"),
            });
        }
        let kind = match self.text_param(node, "kind").as_str() {
            "refund" => ExpectedKind::Refund,
            "transfer" => ExpectedKind::Transfer,
            _ => ExpectedKind::Income,
        };
        let after = self.days_param(node, "after_days")?;
        let within = self.days_param(node, "within_days")?.max(after);
        Ok(ExpectedOp::Create {
            kind,
            from: None,
            to_store_id,
            asset,
            amount,
            earliest: self.day_after(now, after),
            latest: self.day_after(now, within),
            state: ExpectedState::Planned,
            reserve: false,
        })
    }

    fn expected_op(&mut self, node: &Node, now: i64) -> Result<ExpectedOp, Fault> {
        Ok(match node.kind.as_str() {
            "action.plan_transfer" | "action.expect" => self.create_op(node, now)?,
            "action.close_deposit" => {
                let after = self.days_param(node, "after_days")?;
                let within = self.days_param(node, "within_days")?.max(after);
                ExpectedOp::CloseDeposit {
                    store_id: self.account(node, "deposit")?,
                    to_store_id: self.account(node, "to")?,
                    earliest: self.day_after(now, after),
                    latest: self.day_after(now, within),
                }
            }
            "action.settle_expected" => ExpectedOp::Settle {
                id: self.item_id(node)?,
            },
            _ => {
                let id = self.item_id(node)?;
                if self.text_param(node, "mode") == "cancel" {
                    ExpectedOp::Cancel { id }
                } else {
                    ExpectedOp::Shift {
                        id,
                        days: self.days_param(node, "days")?,
                    }
                }
            }
        })
    }

    /// One of the expected-money actions: the host does it, the item goes on as `item` and `amount`.
    pub(crate) fn run_expected(&mut self, node: &Node, def: &NodeDef) -> Result<Step, Fault> {
        let now = self.now();
        let op = self.expected_op(node, now)?;
        let item: ExpectedItem = self.host.apply_expected(op, now).map_err(Fault::Error)?;
        self.set_output(node, "item", WfValue::Text(item.id.clone()))?;
        self.set_output(
            node,
            "amount",
            WfValue::Money {
                amount: item.amount,
                currency: item.asset.symbol.to_lowercase(),
            },
        )?;
        Ok(Step::next(
            "out",
            format!("«{}»: {}", def.title.ru, item.amount),
            format!("«{}»: {}", def.title.en, item.amount),
        ))
    }
}

/// The values «Ожидаемые деньги» hands on for an item on `today`.
pub fn expected_trigger_values(
    item: &ExpectedItem,
    today: chrono::NaiveDate,
) -> std::collections::BTreeMap<String, WfValue> {
    let late = chrono::NaiveDate::parse_from_str(&item.latest, "%Y-%m-%d")
        .map_or(0, |latest| (today - latest).num_days().max(0));
    std::collections::BTreeMap::from([
        ("item".to_string(), WfValue::Text(item.id.clone())),
        (
            "amount".to_string(),
            WfValue::Money {
                amount: item.amount,
                currency: item.asset.symbol.to_lowercase(),
            },
        ),
        (
            "account".to_string(),
            WfValue::Account(AccountRef::Store(item.to_store_id.clone())),
        ),
        (
            "days_late".to_string(),
            WfValue::Number(Amount::from(u32::try_from(late).unwrap_or(u32::MAX))),
        ),
    ])
}

/// Whether `item` is in the state «Ожидаемые деньги» fires on for `event` on `today`.
pub fn expected_event_holds(item: &ExpectedItem, event: &str, today: chrono::NaiveDate) -> bool {
    let day = today.format("%Y-%m-%d").to_string();
    match event {
        "opened" => item.state.open() && item.earliest <= day,
        "overdue" => item.overdue(&day),
        "arrived" => item.state == ExpectedState::Arrived,
        "cancelled" => item.state == ExpectedState::Cancelled,
        _ => false,
    }
}
