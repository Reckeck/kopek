//! Chunked entries (OQ-A12): a payload too big for one frame is cut into parts
//! of `PART_LEN` bytes (the last one shorter), each its own frame. Part `n` of
//! entry `id` is sealed under the entry id `"<id>#<n>"` (`#` is outside the id
//! grammar, so no entry can collide with a part) and its own `seq`. The count
//! of parts and every part's length follow from the entry's `raw_len` alone,
//! so a reader knows what each frame must hold before it opens it.

/// Payload bytes of every part but the last.
pub const PART_LEN: usize = 8 * 1024 * 1024;
/// Parts one entry may have (512 GiB of payload).
pub const MAX_PARTS: usize = 65_536;

/// How many parts a payload of `raw_len` bytes takes; `None` for an empty
/// payload or one over the limit.
pub fn part_count(raw_len: u64) -> Option<usize> {
    let count = usize::try_from(raw_len.div_ceil(PART_LEN as u64)).ok()?;
    (1..=MAX_PARTS).contains(&count).then_some(count)
}

/// The payload length of part `number` of an entry of `raw_len` bytes.
pub fn part_raw_len(raw_len: u64, number: usize) -> usize {
    let start = number as u64 * PART_LEN as u64;
    usize::try_from(raw_len.saturating_sub(start)).map_or(PART_LEN, |rest| rest.min(PART_LEN))
}

/// The entry id part `number` of `id` is sealed under (the AAD id).
pub fn part_id(id: &str, number: usize) -> String {
    format!("{id}#{number}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_and_lengths_follow_from_the_raw_len() {
        let part = PART_LEN as u64;
        assert_eq!(part_count(0), None);
        assert_eq!(part_count(1), Some(1));
        assert_eq!(part_count(part), Some(1));
        assert_eq!(part_count(part + 1), Some(2));
        assert_eq!(part_count(part * MAX_PARTS as u64), Some(MAX_PARTS));
        assert_eq!(part_count(part * MAX_PARTS as u64 + 1), None);
        assert_eq!(part_count(u64::MAX), None);
        let raw_len = 2 * part + 5;
        assert_eq!(part_count(raw_len), Some(3));
        let lens: Vec<usize> = (0..3).map(|number| part_raw_len(raw_len, number)).collect();
        assert_eq!(lens, [PART_LEN, PART_LEN, 5]);
        assert_eq!(part_raw_len(part, 0), PART_LEN);
    }

    #[test]
    fn a_part_id_cannot_be_an_entry_id() {
        assert_eq!(part_id("blob/a", 3), "blob/a#3");
        assert!(super::super::check_entry_id(&part_id("blob/a", 3)).is_err());
    }
}
