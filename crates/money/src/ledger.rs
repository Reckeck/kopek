//! The operations list and the operations graph (plan F4).
//!
//! One filter drives both: which wallets, which kinds, a contact, a chain, a
//! date range in the user's zone, whether moves inside one wallet show, and
//! a free-text search. The graph lays the filtered operations out as lanes —
//! one per store, in the order of the wallet tree — with the coordinates
//! computed here, so the UI only draws.

use std::collections::{HashMap, HashSet};

use chrono::NaiveDate;

use kopek_base::Amount;
use kopek_base::calendar::{Calendar, first_of_month, next_month};
use kopek_base::error::{Error, Result};
use kopek_base::time::secs_or_now;
use kopek_model::StoreScope;
use kopek_model::{LegRole, Transaction, TxKind, TxOrigin};

use crate::books::Books;
use crate::tree::{ancestors_of, find_store, resolve_scope, root_of};
use kopek_model::VaultDoc;

/// More nodes than this and the graph is unreadable (and slow): narrow the filter.
pub const GRAPH_NODE_CAP: usize = 2000;

/// What the filter reads from areas that have not moved yet (OD6). Each answer
/// is asked for only when the filter needs it; the vault implements it in the
/// scenario.
pub trait FilterSources {
    /// Ids of the operations that closed a position, replayed over `scope`.
    fn realized_tx_ids(&self, scope: Option<&HashSet<String>>) -> HashSet<String>;
    /// Ids of the operations with a file or a link.
    fn tx_ids_with_attachments(&self) -> Vec<String>;
    /// Ids of the operations the budget could not value.
    fn unpriced_tx_ids(&self) -> HashSet<String>;
    /// Ids of the operations of a property: on its wallets, linked to it,
    /// its utility bills and the payments into its loans.
    fn property_tx_ids(&self, property_id: &str) -> HashSet<String>;
}

/// One wallet of the tree in display order, parents before their sub-accounts:
/// what a lane needs of the portfolio area's tree (OD6).
#[derive(Debug, Clone, PartialEq)]
pub struct WalletRow {
    pub store_id: String,
    /// Names from the top-level wallet down to this one, inclusive.
    pub path: Vec<String>,
    /// 0 for a top-level wallet.
    pub depth: u32,
    /// The store has sub-accounts.
    pub has_children: bool,
}

/// A span of days the list is for, both ends `YYYY-MM-DD`, inclusive: the
/// period an operation is «for», not the day the money moved (spec I3).
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PeriodFilter {
    pub from: String,
    pub to: String,
}

/// What the operations list and graph show.
#[derive(Debug, Default, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TxFilter {
    /// Wallets; empty = every one.
    #[serde(default)]
    pub scope: StoreScope,
    /// Empty = every kind.
    #[serde(default)]
    pub kinds: Vec<TxKind>,
    #[serde(default)]
    pub contact_id: Option<String>,
    #[serde(default)]
    pub flow_id: Option<String>,
    /// First day, `YYYY-MM-DD` in the user's zone, inclusive.
    #[serde(default)]
    pub from: Option<String>,
    /// Last day, `YYYY-MM-DD` in the user's zone, inclusive.
    #[serde(default)]
    pub to: Option<String>,
    /// Leave out transfers and conversions inside one top-level wallet.
    #[serde(default)]
    pub hide_internal: bool,
    /// Words to find in the comment, categories, assets, stores, contacts or hash.
    #[serde(default)]
    pub text: Option<String>,
    /// Operations that count in this category, as reports count them: they
    /// carry it or one of its subcategories; `""` = without a category.
    #[serde(default)]
    pub category: Option<String>,
    /// With `category`: only operations in the category itself, without any
    /// of its subcategories («Без подкатегории»).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub category_exact: bool,
    /// Currency or asset symbol, case-insensitive: only operations with a leg
    /// in it. Together with `scope` the leg must also sit in a scoped wallet
    /// («the cash wallet's dollars»).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub asset: Option<String>,
    /// Only the operations of this property: on its wallets, linked to it,
    /// its utility bills and the payments into its loans; `""` = no term.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub property_id: Option<String>,
    /// Only transactions that paid a fee (what "Losses" are made of).
    #[serde(default)]
    pub with_fee: bool,
    /// Only transactions that closed a position with a profit or a loss
    /// (what the P&L report adds up).
    #[serde(default)]
    pub realized: bool,
    /// Value in the base currency, by the larger side, at least this much.
    #[serde(default)]
    pub amount_min: Option<Amount>,
    /// Value in the base currency, by the larger side, at most this much.
    #[serde(default)]
    pub amount_max: Option<Amount>,
    /// Only what an automation or a workflow wrote.
    #[serde(default)]
    pub auto_only: bool,
    /// Only what the user entered by hand: no automation, workflow or import.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub manual_only: bool,
    /// Only transfers that opened or settled a personal debt.
    #[serde(default)]
    pub debt_only: bool,
    /// Only operations with a file or a link (Full-New-Attach 6).
    #[serde(default)]
    pub with_attachments: bool,
    /// Only operations the budget could not value: a side had no rate
    /// (Currency-1 · 7).
    #[serde(default)]
    pub unpriced: bool,
    /// Only operations whose period (or, with none, the month of their date)
    /// intersects this span; it combines with `from`/`to` by AND (Q17).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub period: Option<PeriodFilter>,
    /// Only the card purchases of the crypto module (purchases-journal J3): the vault's own operations are left out.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub card_purchases: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum GraphEdgeKind {
    /// The previous operation on the same lane.
    Seq,
    /// Money moved from one lane to another.
    Transfer,
    /// An exchange whose sides sit on two lanes.
    Convert,
    /// The next link of the same chain (`flow_id`).
    Flow,
}

/// One row of the graph: a store, or a store with its sub-accounts folded in.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GraphLane {
    pub store_id: String,
    /// From the top-level wallet down, `A › B`.
    pub name: String,
    pub root_id: String,
    pub depth: u32,
    /// The store has sub-accounts (it can be folded).
    pub has_children: bool,
    /// Its sub-accounts are folded into this lane.
    pub collapsed: bool,
}

/// One transaction on one lane; a transfer between two lanes is two nodes.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GraphNode {
    /// `tx_id:lane`.
    pub id: String,
    pub tx_id: String,
    pub kind: TxKind,
    pub timestamp: String,
    /// Index in `TxGraph::lanes` — the y coordinate.
    pub lane: u32,
    /// Rank in time — the x coordinate; both nodes of a transfer share it.
    pub column: u32,
    /// What moved, in the base currency at the rate of the moment.
    pub value: Amount,
    pub flow_id: Option<String>,
    pub internal: bool,
    pub comment: String,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GraphEdge {
    /// Node ids; the source is always earlier, so the graph has no cycles.
    pub source: String,
    pub target: String,
    pub kind: GraphEdgeKind,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TxGraph {
    pub currency: String,
    pub lanes: Vec<GraphLane>,
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
    /// Columns used: `max(column) + 1`.
    pub columns: u32,
}

/// Newest first by the moment itself (formats with and without milliseconds compare as time, not as text); the
/// same moment puts the one added later first, so a new operation saved within the minute of another stands above it.
pub fn sort_newest_first<T: std::borrow::Borrow<Transaction>>(txs: &mut [T]) {
    txs.reverse();
    txs.sort_by_key(|tx| {
        std::cmp::Reverse(kopek_model::iso_to_millis(&tx.borrow().meta().timestamp))
    });
}

/// The filtered transactions, newest first.
pub fn list_transactions(
    books: &Books,
    sources: &dyn FilterSources,
    filter: &TxFilter,
    zone: &str,
) -> Result<Vec<Transaction>> {
    let mut out = filtered(books, sources, filter, zone)?;
    sort_newest_first(&mut out);
    Ok(out.into_iter().cloned().collect())
}

/// The filtered operations as lines of fields, header first, oldest first, one
/// line per leg: the "Export ▾ › Transactions by filter" of the list.
pub fn transaction_lines(
    books: &Books,
    sources: &dyn FilterSources,
    filter: &TxFilter,
    zone: &str,
) -> Result<Vec<Vec<String>>> {
    let doc = books.doc();
    let mut txs: Vec<(&str, &Transaction)> = filtered(books, sources, filter, zone)?
        .into_iter()
        .map(|tx| ("", tx))
        .collect();
    // The card purchases the screen lists with the same filter (purchases-journal J2): their own kind, the shop as the
    // comment, a refund with its sign turned, so the file adds up to what the list sums.
    txs.extend(
        filtered_purchases(books, sources, filter, zone)?
            .into_iter()
            .map(|tx| ("card_purchase", tx)),
    );
    txs.sort_by(|left, right| left.1.meta().timestamp.cmp(&right.1.meta().timestamp));
    let spending = (txs.iter().any(|(kind, _)| !kind.is_empty())).then(|| books.crypto_purchases());
    let word = |value: serde_json::Value| value.as_str().unwrap_or_default().to_string();
    let mut lines = vec![
        [
            "timestamp",
            "id",
            "kind",
            "store",
            "asset",
            "amount",
            "role",
            "category",
            "comment",
        ]
        .map(String::from)
        .to_vec(),
    ];
    for (derived, tx) in txs {
        let meta = tx.meta();
        let kind = if derived.is_empty() {
            word(serde_json::to_value(tx.kind()).unwrap_or_default())
        } else {
            derived.to_string()
        };
        let fact = spending
            .and_then(|spending| spending.facts.get(&meta.id).filter(|_| !derived.is_empty()));
        let refund =
            fact.is_some() && spending.is_some_and(|spending| spending.refunds.contains(&meta.id));
        let comment = match fact.and_then(|fact| fact.purchase.shop.as_deref()) {
            Some(shop) if meta.comment.is_empty() => shop.to_string(),
            Some(shop) => format!("{shop} · {}", meta.comment),
            None => meta.comment.clone(),
        };
        for leg in tx.legs() {
            let amount = if refund { -leg.amount } else { leg.amount };
            lines.push(vec![
                meta.timestamp.clone(),
                meta.id.clone(),
                kind.clone(),
                find_store(doc, &leg.store_id)
                    .map(|store| store.name.clone())
                    .unwrap_or_else(|| leg.store_id.clone()),
                leg.asset.symbol.clone(),
                amount.to_string(),
                word(serde_json::to_value(leg.role).unwrap_or_default()),
                meta.categories.first().cloned().unwrap_or_default(),
                comment.clone(),
            ]);
        }
    }
    Ok(lines)
}

/// The vault's own operations the filter keeps, newest first: what a page of the journal is cut from.
pub fn filtered_operations<'doc>(
    books: &Books<'doc>,
    sources: &dyn FilterSources,
    filter: &TxFilter,
    zone: &str,
) -> Result<Vec<&'doc Transaction>> {
    let mut out = filtered(books, sources, filter, zone)?;
    sort_newest_first(&mut out);
    Ok(out)
}

/// Whether a filter leaves room for a card purchase at all (purchases-journal J5): a field no purchase answers to
/// (a chain, a realized result, a property, a debt, a fee, how it was made) leaves them all out, and then nothing is
/// projected.
pub fn admits_purchases(filter: &TxFilter) -> bool {
    let kinds = filter.kinds.is_empty() || filter.kinds.contains(&TxKind::Payment);
    let property = filter
        .property_id
        .as_deref()
        .is_some_and(|id| !id.is_empty());
    let flow = filter.flow_id.as_deref().is_some_and(|id| !id.is_empty());
    kinds
        && !property
        && !flow
        && !filter.realized
        && !filter.debt_only
        && !filter.with_fee
        && !filter.auto_only
        && !filter.manual_only
}

/// The card purchases of the crypto module the filter keeps, as the derived payments `Books` builds (card-fx D13),
/// newest first; the same moment in the order of their ids, the newest id first. A vault that holds no purchase and a
/// filter no purchase can answer to project nothing.
pub fn filtered_purchases<'books>(
    books: &'books Books<'_>,
    sources: &dyn FilterSources,
    filter: &TxFilter,
    zone: &str,
) -> Result<Vec<&'books Transaction>> {
    if !admits_purchases(filter) || !crate::crypto_purchases::holds_purchases(books.doc()) {
        return Ok(Vec::new());
    }
    let matcher = Matcher::new(books, sources, filter, zone)?;
    let spending = books.crypto_purchases();
    let doc = books.doc();
    let mut out: Vec<&Transaction> = spending
        .payments
        .iter()
        .filter(|tx| {
            let fact = spending.facts.get(&tx.meta().id);
            let asset_ok = matcher.asset.is_none_or(|symbol| {
                let in_scope = matcher
                    .ids
                    .as_ref()
                    .is_none_or(|ids| tx.store_ids().iter().any(|id| ids.contains(id)));
                in_scope
                    && fact.is_some_and(|fact| {
                        [
                            &fact.purchase.price_currency,
                            &fact.purchase.charged_currency,
                        ]
                        .into_iter()
                        .flatten()
                        .any(|code| code.trim().eq_ignore_ascii_case(symbol))
                    })
            });
            asset_ok
                && matcher.keeps(books, tx, false)
                && matcher.needle.as_deref().is_none_or(|needle| {
                    let mut text = search_text(doc, tx);
                    if let Some(fact) = fact {
                        for part in [&fact.purchase.shop, &fact.purchase.city]
                            .into_iter()
                            .flatten()
                        {
                            text.push(' ');
                            text.push_str(&part.to_lowercase());
                        }
                    }
                    text.contains(needle)
                })
        })
        .collect();
    out.sort_by(|left, right| {
        let key = |tx: &Transaction| {
            (
                kopek_model::iso_to_millis(&tx.meta().timestamp),
                tx.meta().id.clone(),
            )
        };
        key(right).cmp(&key(left))
    });
    Ok(out)
}

/// The filtered transactions as lanes and edges. `collapsed` lists stores
/// whose sub-accounts fold into the store's own lane.
pub fn tx_graph(
    books: &Books,
    sources: &dyn FilterSources,
    wallets: &[WalletRow],
    filter: &TxFilter,
    collapsed: &[String],
    zone: &str,
) -> Result<TxGraph> {
    let doc = books.doc();
    let mut txs = filtered(books, sources, filter, zone)?;
    // Oldest first; equal moments keep the order they were written in.
    txs.sort_by_key(|tx| secs_or_now(&tx.meta().timestamp));

    let in_scope = (!filter.scope.store_ids.is_empty()).then(|| resolve_scope(doc, &filter.scope));
    let folded: HashSet<&str> = collapsed.iter().map(String::as_str).collect();
    let lane_of = |store_id: &str| -> Option<String> {
        if in_scope.as_ref().is_some_and(|ids| !ids.contains(store_id)) {
            return None;
        }
        let chain = ancestors_of(doc, store_id);
        let outer = chain
            .iter()
            .find(|store| folded.contains(store.id.as_str()));
        Some(outer.map_or_else(|| store_id.to_string(), |store| store.id.clone()))
    };

    // Occurrences: one per lane a transaction touches, source side first.
    let mut occurrences: Vec<(usize, Vec<String>)> = Vec::new();
    let mut used: HashSet<String> = HashSet::new();
    for (index, tx) in txs.iter().enumerate() {
        let mut lanes: Vec<String> = Vec::new();
        let sides = tx
            .accounts()
            .into_iter()
            .filter_map(|account| account.store_id());
        for store_id in sides.map(str::to_string).chain(tx.store_ids()) {
            if let Some(lane) = lane_of(&store_id)
                && !lanes.contains(&lane)
            {
                lanes.push(lane);
            }
        }
        used.extend(lanes.iter().cloned());
        occurrences.push((index, lanes));
    }
    let node_count: usize = occurrences.iter().map(|(_, lanes)| lanes.len()).sum();
    if node_count > GRAPH_NODE_CAP {
        return Err(Error::TooLarge(format!(
            "{node_count} nodes, at most {GRAPH_NODE_CAP}"
        )));
    }

    let lanes: Vec<GraphLane> = wallets
        .iter()
        .filter(|wallet| used.contains(&wallet.store_id))
        .map(|wallet| GraphLane {
            store_id: wallet.store_id.clone(),
            name: wallet.path.join(" › "),
            root_id: root_of(doc, &wallet.store_id),
            depth: wallet.depth,
            has_children: wallet.has_children,
            collapsed: folded.contains(wallet.store_id.as_str()),
        })
        .collect();
    let lane_index: HashMap<&str, u32> = lanes
        .iter()
        .enumerate()
        .map(|(index, lane)| (lane.store_id.as_str(), index as u32))
        .collect();

    let currency = books.base().to_string();
    let mut nodes = Vec::with_capacity(node_count);
    let mut edges = Vec::new();
    let mut last_on_lane: HashMap<String, String> = HashMap::new();
    let mut last_in_flow: HashMap<String, String> = HashMap::new();
    let mut column = 0u32;
    for (index, lanes_of_tx) in &occurrences {
        if lanes_of_tx.is_empty() {
            continue;
        }
        let tx = txs[*index];
        let meta = tx.meta();
        let value = value_in_base(books, tx, &currency);
        let internal = tx.is_internal(|id| root_of(doc, id));
        let ids: Vec<String> = lanes_of_tx
            .iter()
            .map(|lane| format!("{}:{lane}", meta.id))
            .collect();
        for (lane, id) in lanes_of_tx.iter().zip(&ids) {
            nodes.push(GraphNode {
                id: id.clone(),
                tx_id: meta.id.clone(),
                kind: tx.kind(),
                timestamp: meta.timestamp.clone(),
                lane: lane_index.get(lane.as_str()).copied().unwrap_or_default(),
                column,
                value,
                flow_id: meta.flow_id.clone(),
                internal,
                comment: meta.comment.clone(),
            });
            if let Some(previous) = last_on_lane.insert(lane.clone(), id.clone()) {
                edges.push(edge(previous, id.clone(), GraphEdgeKind::Seq));
            }
        }
        let across = if tx.kind() == TxKind::Convert {
            GraphEdgeKind::Convert
        } else {
            GraphEdgeKind::Transfer
        };
        for pair in ids.windows(2) {
            edges.push(edge(pair[0].clone(), pair[1].clone(), across));
        }
        if let Some(flow) = &meta.flow_id {
            if let Some(previous) = last_in_flow.get(flow) {
                edges.push(edge(previous.clone(), ids[0].clone(), GraphEdgeKind::Flow));
            }
            last_in_flow.insert(flow.clone(), ids[ids.len() - 1].clone());
        }
        column += 1;
    }

    Ok(TxGraph {
        currency,
        lanes,
        nodes,
        edges,
        columns: column,
    })
}

fn filtered<'doc>(
    books: &Books<'doc>,
    sources: &dyn FilterSources,
    filter: &TxFilter,
    zone: &str,
) -> Result<Vec<&'doc Transaction>> {
    if filter.card_purchases {
        return Ok(Vec::new());
    }
    let matcher = Matcher::new(books, sources, filter, zone)?;
    let doc = books.doc();
    Ok(doc
        .transactions
        .iter()
        .filter(|tx| {
            matcher.asset.is_none_or(|symbol| {
                tx.legs().iter().any(|leg| {
                    leg.asset.symbol.eq_ignore_ascii_case(symbol)
                        && matcher
                            .ids
                            .as_ref()
                            .is_none_or(|ids| ids.contains(&leg.store_id))
                })
            })
        })
        .filter(|tx| matcher.keeps(books, tx, true))
        .filter(|tx| {
            matcher
                .needle
                .as_deref()
                .is_none_or(|needle| search_text(doc, tx).contains(needle))
        })
        .collect())
}

/// One filter read once for a request: the terms every row is held against, the vault's operations and the derived
/// card purchases alike. The asset and the text are the caller's: a purchase answers them by its own fields.
struct Matcher<'req> {
    filter: &'req TxFilter,
    cal: Calendar,
    from: Option<NaiveDate>,
    to: Option<NaiveDate>,
    period: Option<(NaiveDate, NaiveDate)>,
    ids: Option<HashSet<String>>,
    needle: Option<String>,
    contact: Option<&'req str>,
    flow: Option<&'req str>,
    asset: Option<&'req str>,
    realized: Option<HashSet<String>>,
    attached: HashSet<String>,
    property: Option<HashSet<String>>,
    unpriced: HashSet<String>,
    priced: bool,
}

impl<'req> Matcher<'req> {
    fn new(
        books: &Books<'_>,
        sources: &dyn FilterSources,
        filter: &'req TxFilter,
        zone: &str,
    ) -> Result<Self> {
        let doc = books.doc();
        let period = match &filter.period {
            None => None,
            Some(span) => Some((
                parse_day(Some(&span.from))?.ok_or_else(empty_period_end)?,
                parse_day(Some(&span.to))?.ok_or_else(empty_period_end)?,
            )),
        };
        let ids = (!filter.scope.store_ids.is_empty()).then(|| resolve_scope(doc, &filter.scope));
        // The P&L replay of the same wallets says which transactions realized something.
        let realized = filter
            .realized
            .then(|| sources.realized_tx_ids(ids.as_ref()));
        Ok(Self {
            filter,
            cal: Calendar::new(zone),
            from: parse_day(filter.from.as_deref())?,
            to: parse_day(filter.to.as_deref())?,
            period,
            ids,
            needle: filter
                .text
                .as_deref()
                .map(|text| text.trim().to_lowercase())
                .filter(|text| !text.is_empty()),
            contact: filter.contact_id.as_deref().filter(|id| !id.is_empty()),
            flow: filter.flow_id.as_deref().filter(|id| !id.is_empty()),
            asset: filter.asset.as_deref().filter(|symbol| !symbol.is_empty()),
            realized,
            attached: if filter.with_attachments {
                sources.tx_ids_with_attachments().into_iter().collect()
            } else {
                HashSet::new()
            },
            property: filter
                .property_id
                .as_deref()
                .filter(|id| !id.is_empty())
                .map(|id| sources.property_tx_ids(id)),
            unpriced: if filter.unpriced {
                sources.unpriced_tx_ids()
            } else {
                HashSet::new()
            },
            // Converting every operation only when the filter asks for a value.
            priced: filter.amount_min.is_some() || filter.amount_max.is_some(),
        })
    }

    /// Every term but the asset and the text. `own`: an operation of the vault, not a derived card purchase (a
    /// purchase was made by no one in the app: it is neither «by hand» nor «automatic», D13).
    fn keeps(&self, books: &Books<'_>, tx: &Transaction, own: bool) -> bool {
        let doc = books.doc();
        let filter = self.filter;
        let meta = tx.meta();
        let day = || self.cal.date_of(secs_or_now(&meta.timestamp));
        self.ids
            .as_ref()
            .is_none_or(|ids| ids.iter().any(|id| tx.touches(id)))
            && self
                .property
                .as_ref()
                .is_none_or(|set| set.contains(&meta.id))
            && (filter.kinds.is_empty() || filter.kinds.contains(&tx.kind()))
            && self.contact.is_none_or(|id| tx.contact_ids().contains(&id))
            && self
                .flow
                .is_none_or(|id| meta.flow_id.as_deref() == Some(id))
            && ((self.from.is_none() && self.to.is_none()) || {
                let day = day();
                self.from.is_none_or(|first| day >= first) && self.to.is_none_or(|last| day <= last)
            })
            && self
                .period
                .is_none_or(|span| intersects_period(tx, span, &self.cal))
            && (!filter.hide_internal || !tx.is_internal(|id| root_of(doc, id)))
            && (!filter.with_fee || (own && tx.legs().iter().any(|leg| leg.role == LegRole::Fee)))
            && (!filter.with_attachments || self.attached.contains(&meta.id))
            && (!filter.unpriced || self.unpriced.contains(&meta.id))
            && self
                .realized
                .as_ref()
                .is_none_or(|set| set.contains(&meta.id))
            && (!filter.auto_only
                || (own && !matches!(meta.origin, TxOrigin::Manual | TxOrigin::Import { .. })))
            && (!filter.manual_only || (own && matches!(meta.origin, TxOrigin::Manual)))
            && (!filter.debt_only
                || matches!(tx, Transaction::Transfer(transfer) if transfer.debt.is_some()))
            && (!self.priced || {
                let value = value_in_base(books, tx, books.base());
                filter.amount_min.is_none_or(|min| value >= min)
                    && filter.amount_max.is_none_or(|max| value <= max)
            })
            && filter.category.as_deref().is_none_or(|key| {
                let carried = &meta.categories;
                let tree = kopek_model::CategoryTree::new(&doc.categories);
                match key {
                    // Only a spending or an income needs a category (V5); a transfer, an exchange or a
                    // correction is not «without» one (owner, 29.11: «Почему переводу нужна категория?»).
                    "" => {
                        carried.is_empty() && matches!(tx.kind(), TxKind::Payment | TxKind::Topup)
                    }
                    _ if filter.category_exact => tree.exact(key, carried),
                    _ => tree.covers(key, carried),
                }
            })
    }
}

/// Everything a search can match, lowercased.
fn search_text(doc: &VaultDoc, tx: &Transaction) -> String {
    let meta = tx.meta();
    let mut parts: Vec<String> = vec![meta.comment.clone()];
    parts.extend(meta.categories.iter().cloned());
    for leg in tx.legs() {
        parts.push(leg.asset.symbol.clone());
        parts.push(leg.asset.name.clone());
    }
    for id in tx.store_ids() {
        if let Some(store) = find_store(doc, &id) {
            parts.push(store.name.clone());
        }
    }
    for id in tx.contact_ids() {
        if let Some(contact) = doc.contacts.iter().find(|contact| contact.id == id) {
            parts.push(contact.name.clone());
        }
    }
    for account in tx.accounts() {
        if let kopek_model::AccountRef::Raw(raw) = account {
            parts.push(raw.clone());
        }
    }
    for (_, hash) in tx.on_chain_refs() {
        parts.extend(hash.map(str::to_string));
    }
    // File names and link captions: "where was the skycapital receipt?".
    for item in doc.attachments.iter().filter(|item| {
        item.removed_at.is_none()
            && item.owner.kind == kopek_model::EntityKind::Tx
            && item.owner.id == meta.id
    }) {
        parts.push(item.title.clone());
        parts.extend(item.url.clone());
    }
    parts.join(" ").to_lowercase()
}

fn empty_period_end() -> Error {
    Error::InvalidInput("period: both ends must look like YYYY-MM-DD".into())
}

/// Whether the span the operation is for meets `span`. Without a period the
/// operation is for the month of its date.
fn intersects_period(tx: &Transaction, span: (NaiveDate, NaiveDate), cal: &Calendar) -> bool {
    let meta = tx.meta();
    let own = meta.period.as_ref().and_then(|period| {
        let start = NaiveDate::parse_from_str(&period.start, "%Y-%m-%d").ok()?;
        let end = NaiveDate::parse_from_str(&period.end, "%Y-%m-%d").ok()?;
        Some((start, end))
    });
    let (start, end) = own.unwrap_or_else(|| {
        let day = cal.date_of(secs_or_now(&meta.timestamp));
        (
            first_of_month(day),
            next_month(first_of_month(day)).pred_opt().unwrap_or(day),
        )
    });
    start <= span.1 && end >= span.0
}

fn parse_day(raw: Option<&str>) -> Result<Option<NaiveDate>> {
    match raw.map(str::trim).filter(|raw| !raw.is_empty()) {
        None => Ok(None),
        Some(raw) => NaiveDate::parse_from_str(raw, "%Y-%m-%d")
            .map(Some)
            .map_err(|_| Error::InvalidInput(format!("date {raw}: expected YYYY-MM-DD"))),
    }
}

fn edge(source: String, target: String, kind: GraphEdgeKind) -> GraphEdge {
    GraphEdge {
        source,
        target,
        kind,
    }
}

/// The larger of what left and what arrived, by principal legs, in `base`.
fn value_in_base(books: &Books, tx: &Transaction, base: &str) -> Amount {
    let secs = secs_or_now(&tx.meta().timestamp);
    let (mut gave, mut got) = (Amount::ZERO, Amount::ZERO);
    for leg in tx
        .legs()
        .iter()
        .filter(|leg| leg.role == LegRole::Principal)
    {
        let value = leg.amount.abs() * books.rate_book().leg_price_in_base(leg, base, secs);
        if leg.amount.is_negative() {
            gave += value;
        } else {
            got += value;
        }
    }
    gave.max(got).round(2)
}

#[cfg(test)]
#[path = "ledger_tests.rs"]
mod tests;
