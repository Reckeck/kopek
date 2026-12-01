//! Nodes of planned and in-transit money (redesign v3.4, ADR 06, T114): the trigger «Ожидаемые деньги» and the
//! actions that plan, expect, close a deposit, mark an item arrived and move or cancel one. The data nodes
//! `data.expected` and `data.reserved` live with the capital plan.

use serde_json::json;

use super::catalog::{
    NodeDef, NodeGroup, ParamKind, flow_in, flow_out, param, port, select, txt, wired,
};
use super::types::PortType as Ty;

/// What «Ожидаемые деньги» fires on.
pub const EXPECTED_EVENTS: [&str; 4] = ["opened", "overdue", "arrived", "cancelled"];

fn item_outputs() -> Vec<super::catalog::PortDef> {
    vec![
        flow_out(),
        port("item", Ty::Text, txt("Ожидание", "Expected item")),
        port("amount", Ty::Money, txt("Сумма", "Amount")),
    ]
}

fn days(
    name: &'static str,
    ru: &'static str,
    en: &'static str,
    default: &str,
) -> super::catalog::ParamDef {
    param(name, ParamKind::Number, txt(ru, en), json!(default))
}

pub(super) fn expected_nodes(out: &mut Vec<NodeDef>) {
    out.push(NodeDef {
        kind: "trigger.expected",
        group: NodeGroup::Trigger,
        title: txt("Ожидаемые деньги", "Expected money"),
        description: txt(
            "Когда у ожидаемых денег открылось окно, они просрочены, пришли или отменены.",
            "When expected money's window opens, it is overdue, arrives or is cancelled.",
        ),
        help: txt(
            "Срабатывает по одному разу на каждое ожидание и событие. «Просрочено» — после крайней даты.",
            "Fires once per item and event. «Overdue» is after the latest date.",
        ),
        inputs: vec![],
        outputs: vec![
            flow_out(),
            port("item", Ty::Text, txt("Ожидание", "Expected item")),
            port("amount", Ty::Money, txt("Сумма", "Amount")),
            port("account", Ty::Account, txt("Куда", "To")),
            port("days_late", Ty::Number, txt("Дней просрочки", "Days late")),
        ],
        params: vec![param(
            "event",
            select(&[
                ("opened", txt("открылось окно", "the window opened")),
                ("overdue", txt("просрочено", "overdue")),
                ("arrived", txt("пришло", "arrived")),
                ("cancelled", txt("отменено", "cancelled")),
            ]),
            txt("Событие", "Event"),
            json!("overdue"),
        )],
        advanced: false,
        keywords: vec!["ожидаю", "в пути", "просрочено", "пришло", "expected", "in transit", "overdue"],
    });

    let mut inputs = vec![flow_in(), port("amount", Ty::Money, txt("Сумма", "Amount"))];
    let mut params = vec![
        wired(
            "from",
            ParamKind::Account,
            Ty::Account,
            txt("Откуда", "From"),
            json!(null),
            &mut inputs,
        ),
        wired(
            "to",
            ParamKind::Account,
            Ty::Account,
            txt("Куда", "To"),
            json!(null),
            &mut inputs,
        ),
    ];
    params.extend([
        days("in_days", "Через, дней", "In, days", "1"),
        param(
            "reserve",
            ParamKind::Bool,
            txt("Отложить сумму сейчас", "Put the sum aside now"),
            json!(true),
        ),
    ]);
    out.push(NodeDef {
        kind: "action.plan_transfer",
        group: NodeGroup::Action,
        title: txt("Запланировать перевод", "Plan a transfer"),
        description: txt(
            "Перевод между своими счетами на дату — сумма откладывается из «Можно потратить».",
            "A transfer between your accounts on a date — the sum leaves «Can spend».",
        ),
        help: txt(
            "Перевод не записывается: в день перевода «Нужно сделать» спросит «Перевёл / Позже / Не буду».",
            "Nothing is booked: on the day «To do» asks «Moved it / Later / Won't».",
        ),
        inputs,
        outputs: item_outputs(),
        params,
        advanced: false,
        keywords: vec!["запланировать", "перевод", "отложить", "plan", "transfer", "reserve"],
    });

    let mut inputs = vec![flow_in(), port("amount", Ty::Money, txt("Сумма", "Amount"))];
    let mut params = vec![wired(
        "to",
        ParamKind::Account,
        Ty::Account,
        txt("Куда", "To"),
        json!(null),
        &mut inputs,
    )];
    params.extend([
        param(
            "kind",
            select(&[
                ("income", txt("поступление", "incoming")),
                ("refund", txt("возврат", "refund")),
                ("transfer", txt("перевод", "transfer")),
            ]),
            txt("Что ждём", "What"),
            json!("income"),
        ),
        days(
            "after_days",
            "Не раньше чем через, дней",
            "Not before, days",
            "0",
        ),
        days(
            "within_days",
            "Не позже чем через, дней",
            "Within, days",
            "7",
        ),
    ]);
    out.push(NodeDef {
        kind: "action.expect",
        group: NodeGroup::Action,
        title: txt("Ожидать деньги", "Expect money"),
        description: txt(
            "Деньги со стороны в окне дат: в капитал войдут, только когда придут.",
            "Money from outside within a window of days: it joins capital only on arrival.",
        ),
        help: txt(
            "С первого дня окна спросим «Пришли деньги?», после последнего — «Просрочено».",
            "From the window's first day we ask «Has the money arrived?», after its last — «Overdue».",
        ),
        inputs,
        outputs: item_outputs(),
        params,
        advanced: false,
        keywords: vec!["ожидать", "возврат", "поступление", "expect", "refund", "incoming"],
    });

    let mut inputs = vec![flow_in()];
    let mut params = vec![
        wired(
            "deposit",
            ParamKind::Account,
            Ty::Account,
            txt("Вклад", "Deposit"),
            json!(null),
            &mut inputs,
        ),
        wired(
            "to",
            ParamKind::Account,
            Ty::Account,
            txt("Куда", "To"),
            json!(null),
            &mut inputs,
        ),
    ];
    params.extend([
        days(
            "after_days",
            "Не раньше чем через, дней",
            "Not before, days",
            "10",
        ),
        days(
            "within_days",
            "Банк вернёт за, дней",
            "The bank returns within, days",
            "30",
        ),
    ]);
    out.push(NodeDef {
        kind: "action.close_deposit",
        group: NodeGroup::Action,
        title: txt("Закрыть вклад", "Close deposit"),
        description: txt(
            "Досрочно закрывает вклад: сумма уходит «в пути» на счёт, перевод не записывается.",
            "Closes a deposit early: the sum goes «in transit» to an account, no transfer is booked.",
        ),
        help: txt(
            "Проценты при досрочном закрытии теряются. Деньги придут через «Отметить: пришло».",
            "Interest is lost on an early closing. The money arrives through «Mark: arrived».",
        ),
        inputs,
        outputs: item_outputs(),
        params,
        advanced: true,
        keywords: vec!["вклад", "закрыть", "deposit", "close"],
    });

    out.push(NodeDef {
        kind: "action.settle_expected",
        group: NodeGroup::Action,
        title: txt("Отметить: пришло", "Mark: arrived"),
        description: txt(
            "Записывает ожидание операцией: перевод со своего счёта или доход со стороны.",
            "Books the item as an operation: a transfer from your account or income from outside.",
        ),
        help: txt(
            "«Ожидание» — выход триггера «Ожидаемые деньги» или узла, который его создал.",
            "«Expected item» comes from the «Expected money» trigger or the node that made it.",
        ),
        inputs: vec![
            flow_in(),
            port("item", Ty::Text, txt("Ожидание", "Expected item")),
        ],
        outputs: item_outputs(),
        params: vec![],
        advanced: false,
        keywords: vec!["пришло", "записать", "arrived", "settle"],
    });

    out.push(NodeDef {
        kind: "action.update_expected",
        group: NodeGroup::Action,
        title: txt("Продлить или отменить", "Extend or cancel"),
        description: txt(
            "Сдвигает окно ожидания на N дней или отменяет его.",
            "Moves an item's window by N days or cancels it.",
        ),
        help: txt(
            "Отменённое не считается ни в капитале, ни в «Можно потратить».",
            "A cancelled item counts neither in capital nor in «Can spend».",
        ),
        inputs: vec![
            flow_in(),
            port("item", Ty::Text, txt("Ожидание", "Expected item")),
        ],
        outputs: item_outputs(),
        params: vec![
            param(
                "mode",
                select(&[
                    ("extend", txt("продлить", "extend")),
                    ("cancel", txt("отменить", "cancel")),
                ]),
                txt("Что сделать", "What to do"),
                json!("extend"),
            ),
            days("days", "На сколько дней", "By days", "7"),
        ],
        advanced: false,
        keywords: vec!["продлить", "отменить", "extend", "cancel"],
    });
}
