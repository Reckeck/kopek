//! A guess of the app's own category from a merchant category code (card-fx D15). Only names the built-in
//! keys; whether the vault has one and whether it is an expense is the caller's check.

/// `(first, last, category key)`; the first row that holds the code wins, so the narrow ranges go first.
const MCC_RANGES: &[(u16, u16, &str)] = &[
    (4121, 4121, "taxi"),
    (4111, 4131, "transport"),
    (4784, 4789, "transport"),
    (4511, 4511, "travel"),
    (3000, 3299, "travel"),
    (3500, 3999, "travel"),
    (7011, 7011, "travel"),
    (4722, 4722, "travel"),
    (4814, 4814, "mobile"),
    (4816, 4816, "internet"),
    (4899, 4899, "subscriptions"),
    (4900, 4900, "utilities"),
    (5411, 5499, "groceries"),
    (5811, 5814, "food_delivery"),
    (5541, 5542, "fuel"),
    (5983, 5983, "fuel"),
    (5912, 5912, "pharmacy"),
    (8011, 8099, "medicine"),
    (5611, 5699, "clothing"),
    (5944, 5948, "clothing"),
    (7230, 7298, "beauty"),
    (8211, 8299, "education"),
    (5995, 5995, "pets"),
    (5815, 5815, "subscriptions"),
    (5816, 5818, "entertainment"),
    (7832, 7841, "entertainment"),
    (7922, 7922, "entertainment"),
    (7991, 7999, "entertainment"),
];

/// The built-in category key a merchant category code points at, `None` for a code the table does not know.
pub fn category_of_mcc(mcc: &str) -> Option<&'static str> {
    let code: u16 = mcc.trim().parse().ok()?;
    MCC_RANGES
        .iter()
        .find(|(first, last, _)| (*first..=*last).contains(&code))
        .map(|(_, _, key)| *key)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_codes_of_everyday_shops_name_their_category() {
        assert_eq!(category_of_mcc("5411"), Some("groceries"));
        assert_eq!(category_of_mcc(" 5812 "), Some("food_delivery"));
        assert_eq!(category_of_mcc("4121"), Some("taxi"));
        assert_eq!(category_of_mcc("4111"), Some("transport"));
        assert_eq!(category_of_mcc("5541"), Some("fuel"));
        assert_eq!(category_of_mcc("3012"), Some("travel"));
        assert_eq!(category_of_mcc("4814"), Some("mobile"));
    }

    #[test]
    fn an_unknown_or_unreadable_code_names_nothing() {
        assert_eq!(category_of_mcc("9999"), None);
        assert_eq!(category_of_mcc("abc"), None);
        assert_eq!(category_of_mcc(""), None);
    }
}
