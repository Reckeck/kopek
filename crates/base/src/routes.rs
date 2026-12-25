//! Names of the UI routes the backend links to (notices, the tray). The UI
//! router owns the list; `tests/checks/routes.check.ts` checks each name here
//! against `src/app/providers/router`, so a renamed route fails `mise run check`.
//! A link may carry a query after the name (`notifications?view=reminders`): a
//! view of one page rather than a route of its own.

#[macro_export]
macro_rules! routes {
    ($($const_name:ident = $value:literal,)+) => {
        $(
            #[doc = concat!("The route `", $value, "`.")]
            pub const $const_name: &str = $value;
        )+
        /// Every route name above.
        pub const ALL: &[&str] = &[$($const_name),+];
    };
}

routes! {
    DASHBOARD = "dashboard",
    CAPITAL = "money-wealth",
    TRANSACTIONS = "money-operations",
    TRANSACTIONS_CALENDAR = "money-operations?view=calendar",
    MONEY = "money",
    PEOPLE = "contacts",
    AUTOMATIONS = "automations",
    AUTOMATIONS_JOURNAL = "automations-journal",
    UPCOMING = "money-upcoming",
    UPCOMING_UTILITIES = "money-upcoming?view=utilities",
    NOTIFICATIONS = "notifications",
    NOTIFICATIONS_REMINDERS = "notifications?view=reminders",
    NOTIFICATIONS_ALERTS = "notifications?view=alerts",
    NOTIFICATIONS_SETTINGS = "notifications?view=settings",
    SETTINGS = "settings",
    SETTINGS_SOURCES = "settings?section=sources",
    WALLET = "wallet",
    SHARED_EVENT = "money-together-event",
    CATEGORIES = "money-categories",
    WORKFLOW_EDIT = "workflow-edit",
}

/// The former name of [`NOTIFICATIONS_ALERTS`]: `kopek-reports` still names it (another task owns that crate now);
/// it holds the new link.
pub const AUTOMATIONS_ALERTS: &str = NOTIFICATIONS_ALERTS;
/// The former name of [`NOTIFICATIONS_REMINDERS`], see [`AUTOMATIONS_ALERTS`].
pub const BILLS_REMINDERS: &str = NOTIFICATIONS_REMINDERS;

/// The inflation section of the settings window (`?settings=<group>&section=<id>`).
pub const SETTINGS_INFLATION: &str = "/?settings=accounting&section=inflation";

/// Links of older builds whose page was merged into another (Q33): a notice in the vault's log or a locked snapshot
/// may still hold one. Both the route name and the path it had are listed.
const RENAMED: &[(&str, &str)] = &[
    ("money-health", MONEY),
    ("/money/health", MONEY),
    ("automations-reminders", NOTIFICATIONS_REMINDERS),
    ("/automations/reminders", NOTIFICATIONS_REMINDERS),
    // «Платежи» lost its address (budget v2): bills and reminders had their own page.
    ("money-regular?view=reminders", NOTIFICATIONS_REMINDERS),
    ("money-regular?view=utilities", UPCOMING_UTILITIES),
    ("money-regular", UPCOMING_UTILITIES),
    // «Счета и напоминания» and «Запланировано» joined «Скоро», the reminders and the price alerts «Уведомления»,
    // the notification settings left «Настройки» for it (soon-notices).
    ("money-bills?view=reminders", NOTIFICATIONS_REMINDERS),
    ("money-bills?view=utilities", UPCOMING_UTILITIES),
    ("money-bills", UPCOMING),
    ("/money/bills", UPCOMING),
    ("planned", UPCOMING),
    ("/planned", UPCOMING),
    ("automations-alerts", NOTIFICATIONS_ALERTS),
    ("/automations/alerts", NOTIFICATIONS_ALERTS),
    ("settings?section=notifications", NOTIFICATIONS_SETTINGS),
    ("automations-sources", SETTINGS_SOURCES),
    ("/automations/sources", SETTINGS_SOURCES),
    ("stores", CAPITAL),
    ("/stores", CAPITAL),
    ("transactions-calendar", TRANSACTIONS_CALENDAR),
    ("/transactions/calendar", TRANSACTIONS_CALENDAR),
    // «Операции» became a tab of «Бюджет» (budget rework W2): `/transactions` → `/money/operations`.
    ("transactions", TRANSACTIONS),
    ("/transactions", TRANSACTIONS),
    ("transactions?view=calendar", TRANSACTIONS_CALENDAR),
    ("/transactions?view=calendar", TRANSACTIONS_CALENDAR),
    // «Темп месяца» and «Куда делись» are gone (budget rework W3): the month's flow answers both.
    ("money-pace", MONEY),
    ("/money/pace", MONEY),
    ("money-where", MONEY),
    ("/money/where", MONEY),
];

/// The route name of a link, without its `:id` or `?query`.
fn route_name(link: &str) -> &str {
    link.split([':', '?']).next().unwrap_or(link)
}

/// Where a notice leads: a route name (with a `:id` or a `?query`), an `open:kind:id` card or an absolute path.
pub fn is_known_link(link: &str) -> bool {
    link.starts_with('/')
        || link.starts_with("open:")
        || ALL
            .iter()
            .any(|known| route_name(known) == route_name(link))
}

/// A stored link as this build reads it: a link of a merged page leads to the page it joined, anything else stays.
pub fn current_link(link: &str) -> String {
    RENAMED
        .iter()
        .find(|(old, _)| *old == link)
        .map_or_else(|| link.to_string(), |(_, new)| (*new).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_unique_and_kebab_case() {
        let mut seen = std::collections::HashSet::new();
        for link in ALL {
            assert!(seen.insert(*link), "{link} is listed twice");
            let (name, query) = link.split_once('?').unwrap_or((link, ""));
            assert!(name.chars().all(|ch| ch.is_ascii_lowercase() || ch == '-'));
            assert!(
                query
                    .chars()
                    .all(|ch| ch.is_ascii_lowercase() || "-=&".contains(ch))
            );
        }
    }

    #[test]
    fn links_are_known() {
        assert!(is_known_link(NOTIFICATIONS_ALERTS));
        assert!(is_known_link(SETTINGS_INFLATION));
        assert!(is_known_link(NOTIFICATIONS_REMINDERS));
        assert!(is_known_link(UPCOMING_UTILITIES));
        assert!(!is_known_link("money-bills"));
        assert!(!is_known_link("planned"));
        assert!(!is_known_link("automations-alerts"));
        assert!(is_known_link("wallet:abc"));
        assert!(is_known_link("open:goal:abc"));
        assert!(!is_known_link("planning-alerts"));
        assert!(!is_known_link("money-health"));
        assert!(!is_known_link("transactions"));
    }

    #[test]
    fn old_links_lead_to_the_merged_pages() {
        assert_eq!(current_link("money-health"), MONEY);
        assert_eq!(
            current_link("automations-reminders"),
            NOTIFICATIONS_REMINDERS
        );
        assert_eq!(current_link("automations-sources"), SETTINGS_SOURCES);
        assert_eq!(current_link("stores"), CAPITAL);
        assert_eq!(current_link("transactions-calendar"), TRANSACTIONS_CALENDAR);
        assert_eq!(
            current_link("/automations/reminders"),
            NOTIFICATIONS_REMINDERS
        );
        assert_eq!(
            current_link("money-regular?view=reminders"),
            NOTIFICATIONS_REMINDERS
        );
        assert_eq!(
            current_link("money-bills?view=reminders"),
            "notifications?view=reminders"
        );
        assert_eq!(
            current_link("money-bills?view=utilities"),
            "money-upcoming?view=utilities"
        );
        assert_eq!(current_link("money-bills"), UPCOMING);
        assert_eq!(current_link("planned"), UPCOMING);
        assert_eq!(current_link("/planned"), UPCOMING);
        assert_eq!(
            current_link("automations-alerts"),
            "notifications?view=alerts"
        );
        assert_eq!(current_link("/automations/alerts"), NOTIFICATIONS_ALERTS);
        assert_eq!(AUTOMATIONS_ALERTS, NOTIFICATIONS_ALERTS);
        assert_eq!(BILLS_REMINDERS, NOTIFICATIONS_REMINDERS);
        assert_eq!(
            current_link("settings?section=notifications"),
            NOTIFICATIONS_SETTINGS
        );
        assert_eq!(current_link("transactions"), "money-operations");
        assert_eq!(current_link("/transactions"), TRANSACTIONS);
        assert_eq!(
            current_link("transactions?view=calendar"),
            TRANSACTIONS_CALENDAR
        );
        assert_eq!(current_link("money-pace"), MONEY);
        assert_eq!(current_link("/money/where"), MONEY);
        assert_eq!(current_link("wallet:abc"), "wallet:abc");
        assert_eq!(current_link(AUTOMATIONS), AUTOMATIONS);
        for (_, new) in RENAMED {
            assert!(is_known_link(new), "{new} is no current link");
        }
    }
}
