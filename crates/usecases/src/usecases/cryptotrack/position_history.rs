//! The value of the DeFi positions over time (`crypto_positions_value_history`).
//!
//! One position: the points its own operations make
//! ([`position_value_series`]) and, as the last point, what it is worth now
//! (a closed one ends at a real zero on the day it was closed). All positions:
//! at every moment any of them has a point, the sum of what each held then — a
//! position that has not started yet adds nothing, one that has ended keeps its
//! final value. A position with no stored operation has only its last point.

use std::collections::BTreeSet;

use crate::Amount;
use crate::cryptotrack::engine::math;
use crate::cryptotrack::protocols::{PositionKey, PositionStatus};
use crate::cryptotrack::service::position_series::{SeriesPoint, position_value_series};
use crate::cryptotrack::service::positions as rules;
use crate::ipc_contract::cryptotrack::positions::{PositionValuePoint, PositionView};
use crate::money::books::Books;

/// The series of one position (`position_id` is its record key) or, with
/// `None`, of all of them. `views` is [`super::positions::crypto_list_positions`]
/// for the same books, `at` the moment of the closing reading of an open one.
pub fn crypto_positions_value_history(
    books: &Books<'_>,
    views: &[PositionView],
    at: &str,
    position_id: Option<&str>,
) -> Vec<PositionValuePoint> {
    let doc = books.doc();
    let series: Vec<Vec<SeriesPoint>> = doc
        .crypto_positions
        .iter()
        .filter(|record| position_id.is_none_or(|wanted| record.id == wanted))
        .filter_map(|record| {
            let view = views.iter().find(|view| view.id == record.id)?;
            let key = PositionKey::new(
                &record.protocol,
                record.chain,
                rules::position_id_of(record),
            );
            let mut points = position_value_series(doc, &key, &record.account_id);
            if let Some(last) = closing_point(view, at, points.last()) {
                points.retain(|point| point.at < last.at);
                points.push(last);
            }
            Some(points)
        })
        .collect();
    combine(&series)
}

/// The position's real value now, or at its close; `None` when it is not known.
fn closing_point(view: &PositionView, at: &str, last: Option<&SeriesPoint>) -> Option<SeriesPoint> {
    let value_usd = view.value_usd?;
    let closed = view.status == PositionStatus::Closed;
    let moment = if closed {
        view.closed_at
            .as_deref()
            .or(last.map(|point| point.at.as_str()))?
    } else {
        at
    };
    Some(SeriesPoint {
        at: moment.to_string(),
        value_usd,
        invested_usd: view
            .invested_usd
            .or(last.map(|point| point.invested_usd))
            .unwrap_or(Amount::ZERO),
    })
}

fn combine(series: &[Vec<SeriesPoint>]) -> Vec<PositionValuePoint> {
    let moments: BTreeSet<&str> = series
        .iter()
        .flatten()
        .map(|point| point.at.as_str())
        .collect();
    moments
        .into_iter()
        .map(|moment| {
            let mut value = Amount::ZERO;
            let mut invested = Amount::ZERO;
            for points in series {
                let upto = points.partition_point(|point| point.at.as_str() <= moment);
                if let Some(point) = upto.checked_sub(1).and_then(|index| points.get(index)) {
                    value = math::add(value, point.value_usd).unwrap_or(value);
                    invested = math::add(invested, point.invested_usd).unwrap_or(invested);
                }
            }
            PositionValuePoint {
                at: moment.to_string(),
                value_usd: value,
                invested_usd: invested,
            }
        })
        .collect()
}
