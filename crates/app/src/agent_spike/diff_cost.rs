//! E6: the cost of a whole-vault diff per agent call on a large invented
//! vault. Ignored by default (it is a measurement); run with
//! `cargo test --release -p trade-app agent_spike::diff_cost -- --ignored --nocapture`.

use std::collections::{BTreeMap, HashMap};
use std::time::{Duration, Instant};

use kopek_base::Amount;
use kopek_model::{
    AssetRef, Contact, KindDetails, PriceStamp, Store, StoreKind, TopupTx, Transaction, TxMeta,
    VaultDoc,
};
use kopek_usecases::service::Session;
use serde_json::Value;

const OPERATIONS: usize = 50_000;
const ACCOUNTS: usize = 300;
const CONTACTS: usize = 2_000;
const RUNS: usize = 5;

fn topup(store_id: &str, index: usize) -> Transaction {
    let mut meta = TxMeta::new(&format!("salary {index}"));
    meta.categories = vec!["salary".into()];
    meta.timestamp = format!("2026-{:02}-{:02}T10:00:00Z", index % 12 + 1, index % 28 + 1);
    Transaction::Topup(TopupTx {
        parts: Vec::new(),
        distribution: None,
        meta,
        store_id: store_id.into(),
        asset: AssetRef::fiat("USD", "US Dollar"),
        amount: Amount::parse(&format!("{}.{:02}", index % 5000, index % 100)).expect("amount"),
        fee: None,
        from: None,
        details: KindDetails::default(),
        price: PriceStamp {
            price_usd: Some(Amount::parse("1").expect("one")),
            ..PriceStamp::default()
        },
    })
}

fn large_doc() -> VaultDoc {
    let dir = tempfile::tempdir().expect("temp dir");
    let session = Session::create_with(dir.path().join("big.wallet"), None).expect("vault");
    let mut doc = session.doc.clone();
    doc.stores = (0..ACCOUNTS)
        .map(|index| Store::new(&format!("Account {index}"), StoreKind::Bank, "#000"))
        .collect();
    doc.contacts = (0..CONTACTS)
        .map(|index| Contact {
            id: uuid::Uuid::new_v4().to_string(),
            name: format!("Contact {index}"),
            note: "an invented note of some length".into(),
            ..Contact::default()
        })
        .collect();
    doc.transactions = (0..OPERATIONS)
        .map(|index| topup(&doc.stores[index % ACCOUNTS].id, index))
        .collect();
    doc
}

/// Changed, added and removed records of one collection, by id.
fn diff_by<T: PartialEq>(before: &[T], after: &[T], key: impl Fn(&T) -> &str) -> usize {
    let old: HashMap<&str, &T> = before.iter().map(|record| (key(record), record)).collect();
    let mut changed = 0;
    let mut seen = 0;
    for record in after {
        match old.get(key(record)) {
            Some(previous) => {
                seen += 1;
                if *previous != record {
                    changed += 1;
                }
            }
            None => changed += 1,
        }
    }
    changed + old.len() - seen
}

/// Typed diff of the main collections.
fn typed_diff(before: &VaultDoc, after: &VaultDoc) -> usize {
    diff_by(&before.transactions, &after.transactions, |tx| {
        tx.meta().id.as_str()
    }) + diff_by(&before.stores, &after.stores, |store| store.id.as_str())
        + diff_by(&before.contacts, &after.contacts, |contact| {
            contact.id.as_str()
        })
}

/// Every synced record by key, the way sync and its undo see a document.
fn records_of(doc: &VaultDoc) -> BTreeMap<String, Value> {
    let mut value = serde_json::to_value(doc).expect("json");
    if let Some(root) = value.as_object_mut() {
        root.remove("sync");
    }
    kopek_sync::view::records(&value)
}

fn generic_diff(before: &BTreeMap<String, Value>, after: &BTreeMap<String, Value>) -> usize {
    let changed = after
        .iter()
        .filter(|(key, value)| before.get(*key) != Some(*value))
        .count();
    changed
        + before
            .keys()
            .filter(|key| !after.contains_key(*key))
            .count()
}

fn resident_mib() -> f64 {
    let statm = std::fs::read_to_string("/proc/self/statm").unwrap_or_default();
    let pages: f64 = statm
        .split_whitespace()
        .nth(1)
        .and_then(|field| field.parse().ok())
        .unwrap_or(0.0);
    pages * 4096.0 / 1_048_576.0
}

fn best(mut runs: Vec<Duration>) -> String {
    runs.sort();
    format!("min {:?} median {:?}", runs[0], runs[runs.len() / 2])
}

fn edit(doc: &mut VaultDoc, count: usize) {
    let step = OPERATIONS / count;
    for index in 0..count {
        doc.transactions[index * step].meta_mut().comment = format!("edited {index}");
    }
}

#[test]
#[ignore = "a measurement for the vault-cli spike"]
fn whole_vault_diff_cost() {
    let rss_start = resident_mib();
    let doc = large_doc();
    let bytes = serde_json::to_vec(&doc).expect("json").len();
    println!(
        "vault: {OPERATIONS} ops, {ACCOUNTS} accounts, {CONTACTS} contacts, json {:.1} MiB, rss +{:.0} MiB",
        bytes as f64 / 1_048_576.0,
        resident_mib() - rss_start
    );

    for count in [1, 500] {
        let mut clone_runs = Vec::new();
        let mut typed_runs = Vec::new();
        let mut generic_runs = Vec::new();
        let mut records_runs = Vec::new();
        for _ in 0..RUNS {
            let started = Instant::now();
            let before = doc.clone();
            clone_runs.push(started.elapsed());

            let mut after = doc.clone();
            edit(&mut after, count);

            let started = Instant::now();
            assert_eq!(typed_diff(&before, &after), count);
            typed_runs.push(started.elapsed());

            let started = Instant::now();
            let old = records_of(&before);
            records_runs.push(started.elapsed());
            let new = records_of(&after);
            assert_eq!(generic_diff(&old, &new), count);
            generic_runs.push(started.elapsed());
        }
        println!("edit {count:>3}: clone {}", best(clone_runs));
        println!(
            "edit {count:>3}: typed diff (3 collections) {}",
            best(typed_runs)
        );
        println!(
            "edit {count:>3}: records of one doc (json) {}",
            best(records_runs)
        );
        println!(
            "edit {count:>3}: generic diff (to_value x2 + records x2 + compare) {}",
            best(generic_runs)
        );
    }
    let before = doc.clone();
    let rss_clone = resident_mib();
    let old = records_of(&before);
    println!(
        "rss: after clone {:.0} MiB, + records of the clone {:.0} MiB",
        rss_clone - rss_start,
        resident_mib() - rss_clone
    );
    drop(old);
}
