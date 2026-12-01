//! How much a run may hold in the values on its wires: a node that repeats,
//! joins or collects can grow a value without bound, so each value and the sum
//! of all a run produces have a ceiling. Past it the run fails.

use super::types::WfValue;

/// Most bytes of one text (or of all the texts inside one value).
pub(crate) const MAX_TEXT_BYTES: usize = 1024 * 1024;
/// Most items in one list, in one value counted through its nested lists.
pub(crate) const MAX_LIST_ITEMS: usize = 10_000;
/// Most bytes all the values a run produces may add up to.
pub(crate) const MAX_RUN_BYTES: usize = 64 * 1024 * 1024;

/// What a value weighs, or why it is too heavy to hold.
pub(crate) fn weigh(value: &WfValue) -> Result<usize, String> {
    let mut items = 0;
    let bytes = weigh_inside(value, &mut items)?;
    if bytes > MAX_TEXT_BYTES {
        return Err(too_large(format!(
            "{bytes} bytes, at most {MAX_TEXT_BYTES}"
        )));
    }
    Ok(bytes)
}

fn weigh_inside(value: &WfValue, items: &mut usize) -> Result<usize, String> {
    const SCALAR: usize = 32;
    match value {
        WfValue::Text(text) | WfValue::Date(text) | WfValue::Category(text) => Ok(text.len()),
        WfValue::List(list) => {
            *items += list.len();
            if *items > MAX_LIST_ITEMS {
                return Err(too_large(format!("more than {MAX_LIST_ITEMS} list items")));
            }
            let mut bytes = SCALAR;
            for item in list {
                bytes += weigh_inside(item, items)?;
            }
            Ok(bytes)
        }
        WfValue::Record(map) => {
            let mut bytes = SCALAR;
            for (key, item) in map {
                bytes += key.len() + weigh_inside(item, items)?;
            }
            Ok(bytes)
        }
        _ => Ok(SCALAR),
    }
}

/// Adds `bytes` to the run's running sum, refusing when it passes the ceiling.
pub(crate) fn charge(total: &mut usize, bytes: usize) -> Result<(), String> {
    *total = total.saturating_add(bytes);
    if *total > MAX_RUN_BYTES {
        return Err(too_large(format!(
            "the run's values add up to more than {MAX_RUN_BYTES} bytes"
        )));
    }
    Ok(())
}

fn too_large(detail: String) -> String {
    format!("a value is too large: {detail}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_text_is_refused() {
        assert!(weigh(&WfValue::Text("x".repeat(MAX_TEXT_BYTES))).is_ok());
        assert!(weigh(&WfValue::Text("x".repeat(MAX_TEXT_BYTES + 1))).is_err());
    }

    #[test]
    fn a_long_list_is_refused_even_when_nested() {
        let flat = WfValue::List(vec![WfValue::Null; MAX_LIST_ITEMS]);
        assert!(weigh(&flat).is_ok());
        let more = WfValue::List(vec![WfValue::Null; MAX_LIST_ITEMS + 1]);
        assert!(weigh(&more).is_err());
        let halves = WfValue::List(vec![
            WfValue::List(vec![WfValue::Null; MAX_LIST_ITEMS / 2]),
            WfValue::List(vec![WfValue::Null; MAX_LIST_ITEMS / 2]),
        ]);
        assert!(weigh(&halves).is_err());
    }

    #[test]
    fn the_run_total_has_a_ceiling() {
        let mut total = 0;
        assert!(charge(&mut total, MAX_RUN_BYTES).is_ok());
        assert!(charge(&mut total, 1).is_err());
    }
}
