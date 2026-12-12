//! The batch of an agent's write: snapshot, diff, refusal, rollback, history,
//! undo, journal and mark. Invented data only.

use chrono::{DateTime, Duration, TimeZone, Utc};
use kopek_model::{
    AgentChange, ChangeAuthor, ChangeCounts, ChangeResult, Contact, MAX_AGENT_CHANGES,
};

use super::*;
use crate::service::Session;

fn vault(dir: &tempfile::TempDir) -> Session {
    Session::create_with(dir.path().join("agent.wallet"), None).expect("vault")
}

fn contact(id: &str, name: &str) -> Contact {
    Contact {
        id: id.into(),
        name: name.into(),
        note: "invented".into(),
        ..Contact::default()
    }
}

fn now() -> DateTime<Utc> {
    Utc.with_ymd_and_hms(2026, 12, 12, 10, 0, 0).unwrap()
}

fn with_contacts(contacts: Vec<Contact>) -> kopek_model::VaultDoc {
    kopek_model::VaultDoc {
        contacts,
        ..kopek_model::VaultDoc::default()
    }
}

const CONTACTS: &[Collection] = &[Collection::Contacts];

fn call() -> AgentCall<'static> {
    AgentCall {
        agent: "agent-1",
        command: "update_contact",
        area: "Contacts",
        touches: CONTACTS,
    }
}

/// Run `body` as the agent's command between `begin_call` and `finish_call`.
fn as_agent(
    vault: &mut Session,
    body: impl FnOnce(&mut Session) -> crate::error::Result<()>,
) -> crate::error::Result<ChangeSummary> {
    let snapshot = begin_call(vault, &call());
    let failed = body(vault).is_err();
    finish_call(vault, &call(), snapshot, failed, now())
}

#[test]
fn the_diff_counts_added_changed_and_removed_records() {
    let mut doc = with_contacts(vec![
        contact("a", "A"),
        contact("b", "B"),
        contact("c", "C"),
    ]);
    let snapshot = begin(&doc, CONTACTS);
    doc.contacts[0].name = "A2".into();
    doc.contacts.remove(1);
    doc.contacts.push(contact("d", "D"));
    let change = finish(&mut doc, snapshot).expect("inside the row");
    assert_eq!(
        change.counts,
        ChangeCounts {
            added: 1,
            changed: 1,
            removed: 1
        }
    );
    assert_eq!(change.size(), 3);
    let ids: Vec<&str> = change
        .records
        .iter()
        .map(|record| record.id.as_str())
        .collect();
    assert_eq!(ids, ["a", "d", "b"]);
}

#[test]
fn reordering_records_is_no_change() {
    let mut doc = with_contacts(vec![contact("a", "A"), contact("b", "B")]);
    let snapshot = begin(&doc, CONTACTS);
    doc.contacts.reverse();
    assert!(finish(&mut doc, snapshot).expect("inside").is_empty());
}

#[test]
fn a_change_outside_the_row_is_refused_and_put_back() {
    let mut doc = with_contacts(vec![contact("a", "A")]);
    let snapshot = begin(&doc, CONTACTS);
    doc.contacts[0].name = "A2".into();
    doc.settings.onboarding_skipped.push("invented".into());
    let refused = finish(&mut doc, snapshot).expect_err("settings are outside");
    assert_eq!(refused.collections, [Collection::Settings]);
    assert_eq!(
        doc.contacts[0].name, "A",
        "the touched collection is put back"
    );
    assert_eq!(
        doc.settings,
        kopek_model::VaultDoc::default().settings,
        "the single object outside is put back"
    );
}

#[test]
fn an_added_record_outside_the_row_is_refused() {
    let mut doc = kopek_model::VaultDoc::default();
    let snapshot = begin(&doc, CONTACTS);
    doc.discarded_imports.push("x".into());
    let refused = finish(&mut doc, snapshot).expect_err("outside");
    assert_eq!(refused.collections, [Collection::DiscardedImports]);
}

#[test]
fn a_failed_command_is_rolled_back_and_journaled() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts = vec![contact("a", "A")];
    let summary = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "half done".into();
        vault.doc.contacts.push(contact("b", "B"));
        Err(crate::error::Error::InvalidInput("invented failure".into()))
    })
    .expect("finish");
    assert_eq!(summary.result, ChangeResult::RolledBack);
    assert_eq!(vault.doc.contacts, vec![contact("a", "A")]);
    let journal = journal(&vault.doc);
    assert_eq!(journal.len(), 1);
    assert_eq!(journal[0].result, ChangeResult::RolledBack);
    assert!(vault.doc.agent_changes[0].records.is_empty());
}

#[test]
fn a_write_that_changes_nothing_leaves_no_entry() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    let summary = as_agent(&mut vault, |_| Ok(())).expect("finish");
    assert_eq!(summary.change_id, None);
    assert!(vault.doc.agent_changes.is_empty());
}

#[test]
fn undo_puts_back_every_record_of_a_clean_change() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts = vec![contact("a", "A"), contact("b", "B")];
    let before = vault.doc.contacts.clone();
    let summary = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "A2".into();
        vault.doc.contacts.remove(1);
        vault.doc.contacts.push(contact("c", "C"));
        Ok(())
    })
    .expect("finish");
    assert_eq!(summary.result, ChangeResult::Applied);
    let change_id = summary.change_id.expect("an entry");

    let report = undo(&mut vault, &change_id, now()).expect("undo");
    assert_eq!(report.restored, 3);
    assert!(report.left.is_empty());
    let mut contacts = vault.doc.contacts.clone();
    contacts.sort_by(|left, right| left.id.cmp(&right.id));
    assert_eq!(contacts, before);
    // The undo is the owner's change, journaled, and the agent's one is marked undone.
    let journal = journal(&vault.doc);
    assert_eq!(journal[0].agent, None);
    assert_eq!(journal[0].command, "undo");
    assert!(journal[1].undone);
    assert!(undo(&mut vault, &change_id, now()).is_err(), "only once");
}

#[test]
fn undo_leaves_and_names_a_record_changed_since() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts = vec![contact("a", "A"), contact("b", "B")];
    let summary = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "A by agent".into();
        vault.doc.contacts[1].name = "B by agent".into();
        Ok(())
    })
    .expect("finish");
    // The owner edits one of them afterwards.
    vault.doc.contacts[1].name = "B by owner".into();

    let report = undo(&mut vault, &summary.change_id.expect("id"), now()).expect("undo");
    assert_eq!(report.restored, 1);
    assert_eq!(report.left, [("contacts".to_string(), "b".to_string())]);
    assert_eq!(vault.doc.contacts[0].name, "A");
    assert_eq!(vault.doc.contacts[1].name, "B by owner");
}

#[test]
fn the_mark_names_the_agent_until_someone_changes_the_record() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts = vec![contact("a", "A")];
    let summary = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "A2".into();
        Ok(())
    })
    .expect("finish");
    let mark = changed_by_agent(&vault.doc, Collection::Contacts, "a").expect("marked");
    assert_eq!(mark.agent, "agent-1");
    assert_eq!(Some(mark.change_id), summary.change_id);
    assert_eq!(
        changed_by_agent(&vault.doc, Collection::Contacts, "zzz"),
        None
    );
    vault.doc.contacts[0].name = "owner".into();
    assert_eq!(
        changed_by_agent(&vault.doc, Collection::Contacts, "a"),
        None
    );
}

#[test]
fn the_journal_carries_no_names_or_amounts() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    as_agent(&mut vault, |vault| {
        vault
            .doc
            .contacts
            .push(contact("a", "Secret Shop 12345.67"));
        Ok(())
    })
    .expect("finish");
    let journal = journal(&vault.doc);
    assert_eq!(journal.len(), 1);
    assert_eq!(
        journal[0].counts,
        ChangeCounts {
            added: 1,
            changed: 0,
            removed: 0
        }
    );
    let text = format!("{journal:?}");
    assert!(!text.contains("Secret Shop"), "{text}");
    assert!(!text.contains("12345"), "{text}");
}

fn entry(index: usize, at: DateTime<Utc>) -> AgentChange {
    AgentChange {
        id: format!("change-{index}"),
        author: ChangeAuthor::Agent("agent-1".into()),
        command: "update_contact".into(),
        area: "Contacts".into(),
        at: at.to_rfc3339(),
        result: ChangeResult::Applied,
        counts: ChangeCounts::default(),
        records: Vec::new(),
        undoes: None,
        undone_by: None,
    }
}

#[test]
fn the_history_keeps_the_newest_200_of_the_last_30_days() {
    let mut doc = kopek_model::VaultDoc {
        agent_changes: (0..MAX_AGENT_CHANGES + 50)
            .map(|index| entry(index, now()))
            .collect(),
        ..kopek_model::VaultDoc::default()
    };
    prune(&mut doc, now());
    assert_eq!(doc.agent_changes.len(), MAX_AGENT_CHANGES);
    assert_eq!(doc.agent_changes[0].id, "change-50");

    doc.agent_changes = vec![
        entry(0, now() - Duration::days(31)),
        entry(1, now() - Duration::days(29)),
    ];
    prune(&mut doc, now());
    let ids: Vec<&str> = doc
        .agent_changes
        .iter()
        .map(|entry| entry.id.as_str())
        .collect();
    assert_eq!(ids, ["change-1"]);
}

#[test]
fn the_history_survives_a_save_and_never_syncs() {
    assert!(kopek_model::LOCAL.contains(&"agent_changes"));
    let dir = tempfile::tempdir().expect("dir");
    let path = dir.path().join("agent.wallet");
    let mut vault = Session::create_with(path.clone(), None).expect("vault");
    as_agent(&mut vault, |vault| {
        vault.doc.contacts.push(contact("a", "A"));
        Ok(())
    })
    .expect("finish");
    vault.persist_now().expect("save");
    drop(vault);
    let reopened = Session::open(path, "").expect("open");
    assert_eq!(reopened.doc.agent_changes.len(), 1);
}

#[test]
fn every_document_field_is_a_collection_or_left_alone() {
    let doc = serde_json::to_value(kopek_model::VaultDoc::default()).expect("doc");
    for name in doc.as_object().expect("object").keys() {
        assert!(
            Collection::from_field(name).is_some() || NOT_COLLECTIONS.contains(&name.as_str()),
            "{name}: add it to agent::collection or NOT_COLLECTIONS"
        );
    }
    for collection in Collection::ALL {
        assert!(doc.get(collection.field()).is_some(), "{collection:?}");
    }
}

#[test]
fn changed_fields_sees_an_edit_in_place() {
    let before = with_contacts(vec![contact("a", "A")]);
    let mut after = before.clone();
    after.contacts[0].note = "edited".into();
    assert_eq!(changed_fields(&before, &after).expect("diff"), ["contacts"]);
}

/// E6 scoped, measured: copy and diff of the operations on 50 000 of them.
/// `cargo test --release -p kopek-usecases agent::tests::timing -- --ignored --nocapture`
#[test]
#[ignore = "a measurement"]
fn timing_on_50_000_operations() {
    use kopek_model::{
        AssetRef, KindDetails, PriceStamp, Store, StoreKind, TopupTx, Transaction, TxMeta,
    };
    let store = Store::new("Account", StoreKind::Bank, "#000");
    let transactions = (0..50_000)
        .map(|index| {
            let mut meta = TxMeta::new(&format!("op {index}"));
            meta.timestamp = "2026-12-01T10:00:00Z".into();
            Transaction::Topup(TopupTx {
                parts: Vec::new(),
                distribution: None,
                meta,
                store_id: store.id.clone(),
                asset: AssetRef::fiat("USD", "US Dollar"),
                amount: kopek_base::Amount::parse(&format!("{index}.5")).expect("amount"),
                fee: None,
                from: None,
                details: KindDetails::default(),
                price: PriceStamp::default(),
            })
        })
        .collect();
    let mut doc = kopek_model::VaultDoc {
        transactions,
        stores: vec![store],
        ..kopek_model::VaultDoc::default()
    };
    let touches = [Collection::Transactions, Collection::Stores];
    let started = std::time::Instant::now();
    let snapshot = begin(&doc, &touches);
    let copied = started.elapsed();
    if let Transaction::Topup(topup) = &mut doc.transactions[123] {
        topup.meta.comment = "edited".into();
    }
    let started = std::time::Instant::now();
    let change = finish(&mut doc, snapshot).expect("inside");
    let diffed = started.elapsed();
    println!(
        "copy {copied:?}, diff {diffed:?}, {} records",
        change.size()
    );
    assert_eq!(change.counts.changed, 1);
}

#[test]
fn agent_compare_sees_the_change_and_take_back_leaves_no_trace() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts.push(contact("a", "A"));
    vault.persist().expect("saved");
    let before = vault.doc.clone();
    let snapshot = begin_call(&vault, &call());
    vault.doc.contacts[0].name = "A2".into();
    vault.doc.contacts.push(contact("b", "B"));
    let change = compare(&vault.doc, &snapshot).expect("inside the row");
    assert_eq!(change.size(), 2);
    assert_eq!(
        compare(&vault.doc, &snapshot).expect("again"),
        change,
        "compare leaves the snapshot as it is"
    );
    take_back(&mut vault, &call(), snapshot).expect("taken back");
    assert!(
        vault.doc == before,
        "the document is as before, history included"
    );
    assert!(journal(&vault.doc).is_empty());
}

#[test]
fn undo_refusals_name_why() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts = vec![contact("a", "A")];
    assert_eq!(
        undo_refusal(&vault.doc, "no-such-change"),
        Some(UndoRefusal::Gone)
    );
    let rolled_back = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "half".into();
        Err(crate::error::Error::InvalidInput("invented".into()))
    })
    .expect("finish")
    .change_id
    .expect("an entry");
    assert_eq!(
        undo_refusal(&vault.doc, &rolled_back),
        Some(UndoRefusal::NotUndoable)
    );
    let applied = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "A2".into();
        Ok(())
    })
    .expect("finish")
    .change_id
    .expect("an entry");
    assert_eq!(undo_refusal(&vault.doc, &applied), None);
    vault.doc.contacts[0].name = "owner".into();
    assert_eq!(
        undo_refusal(&vault.doc, &applied),
        Some(UndoRefusal::ChangedSince),
        "nothing of it is left to put back"
    );
    assert!(undo(&mut vault, &applied, now()).is_err());
    vault.doc.contacts[0].name = "A2".into();
    let report = undo(&mut vault, &applied, now()).expect("undo");
    assert_eq!(
        undo_refusal(&vault.doc, &applied),
        Some(UndoRefusal::AlreadyUndone)
    );
    assert_eq!(
        undo_refusal(&vault.doc, &report.change_id),
        Some(UndoRefusal::NotUndoable),
        "the owner's undo is not undone again"
    );
    for refusal in [
        UndoRefusal::Gone,
        UndoRefusal::NotUndoable,
        UndoRefusal::AlreadyUndone,
        UndoRefusal::ChangedSince,
    ] {
        assert!(refusal.code().starts_with("AGENT_UNDO_"));
        assert!(!refusal.message().is_empty());
    }
}

#[test]
fn the_owner_journal_offers_undo_only_for_an_agents_applied_change_not_undone() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts = vec![contact("a", "A")];
    let applied = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "A2".into();
        Ok(())
    })
    .expect("finish")
    .change_id
    .expect("an entry");
    as_agent(&mut vault, |_| {
        Err(crate::error::Error::InvalidInput("invented".into()))
    })
    .expect("finish");
    let undoable = |doc: &kopek_model::VaultDoc| -> Vec<String> {
        pairing::owner_journal(doc)
            .into_iter()
            .filter_map(|entry| entry.undoable_change().map(str::to_owned))
            .collect()
    };
    assert_eq!(undoable(&vault.doc), std::slice::from_ref(&applied));
    undo(&mut vault, &applied, now()).expect("undo");
    assert!(undoable(&vault.doc).is_empty());
}
