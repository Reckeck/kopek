//! Guards: the client's tables equal the app's.

use super::*;

/// The areas the client names for a command are the table's: its area and `also_reads`.
#[test]
fn the_clients_area_table_equals_the_access_table() {
    use super::super::super::dispatch::area_name;
    let source = include_str!("../../../../kopek-cli/src/calls.rs");
    let mut checked = 0;
    for line in source.lines() {
        let line = line.trim();
        let Some(rest) = line.strip_prefix("(\"") else {
            continue;
        };
        let Some((name, areas)) = rest.split_once("\", &[") else {
            continue;
        };
        let areas: Vec<&str> = areas
            .split(']')
            .next()
            .unwrap()
            .split(',')
            .map(|area| area.trim().trim_matches('"'))
            .filter(|area| !area.is_empty())
            .collect();
        let row = crate::agent_access::find(name).unwrap_or_else(|| panic!("{name} has no row"));
        assert!(row.closed.is_none(), "{name} is closed");
        let mut wanted = vec![area_name(row.area)];
        wanted.extend(row.also_reads.iter().copied().map(area_name));
        wanted.sort();
        let mut given: Vec<String> = areas.iter().map(|area| (*area).to_owned()).collect();
        given.sort();
        assert_eq!(given, wanted, "{name}");
        checked += 1;
    }
    assert!(checked >= 15, "the table was read: {checked}");
}

/// The stand-ins take the arguments the real commands take.
#[test]
fn stand_in_arguments_match_the_commands() {
    let sources = [
        include_str!("../../commands/analytics.rs"),
        include_str!("../../commands/planning.rs"),
        include_str!("../../commands/products.rs"),
        include_str!("../../commands/transactions.rs"),
    ];
    for (command, wanted) in stand_in::COMMANDS {
        let marker = format!("pub async fn {command}(");
        let source = sources
            .iter()
            .find(|source| source.contains(&marker))
            .unwrap_or_else(|| panic!("{command} not found"));
        let signature = source
            .split(&marker)
            .nth(1)
            .unwrap()
            .split(") ->")
            .next()
            .unwrap();
        let real: Vec<&str> = signature
            .lines()
            .filter_map(|argument| argument.split(':').next())
            .map(str::trim)
            .filter(|name| !name.is_empty() && *name != "app" && *name != "state")
            .collect();
        assert_eq!(&real, wanted, "{command}");
    }
}

/// The two real commands the writes use take the arguments the client sends.
#[test]
fn the_write_arguments_are_the_commands() {
    let bulk = include_str!("../../commands/transactions_bulk.rs");
    assert!(
        bulk.contains("pub async fn set_transaction_categories(\n    changes: Vec<TxCategories>,")
    );
    let transactions = include_str!("../../commands/transactions.rs");
    assert!(transactions.contains("pub async fn add_transaction(\n    input: TransactionInput,"));
}

/// Every fiat code of the core's offline list is one `add` accepts.
#[test]
fn the_client_knows_the_cores_fiat_codes() {
    let core: std::collections::BTreeSet<String> = kopek_usecases::appconfig::FALLBACK_FIAT
        .iter()
        .map(|code| code.to_uppercase())
        .collect();
    let client: std::collections::BTreeSet<String> = kopek_cli::writing::FIAT
        .iter()
        .map(|code| (*code).to_owned())
        .collect();
    assert!(client.is_superset(&core));
}

/// The welcome frame carries the zone the app cuts days in, and the client prints it.
#[test]
fn the_welcome_names_the_apps_zone_and_the_answers_print_it() {
    let demo = start_demo();
    demo.set_rights(Demo::all_rights());
    let keys = demo.cli.env.keys_dir().unwrap();
    let key = kopek_cli::key::load(&keys, "analyst").unwrap();
    let mut connection =
        kopek_cli::client::Connection::open(&demo.fixture.socket, Duration::from_secs(20)).unwrap();
    let welcome = connection.hello(&key).unwrap();
    assert_eq!(welcome.zone.as_deref(), Some(zone().as_str()));
    let month = demo.cli.ok(&["month"]);
    assert_eq!(month["time_zone"]["name"], json!(zone()));
    assert_eq!(month["time_zone"]["source"], "app");
}
