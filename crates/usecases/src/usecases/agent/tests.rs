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

fn category(key: &str, name: &str) -> kopek_model::Category {
    kopek_model::Category {
        key: key.into(),
        name: Some(name.into()),
        ..kopek_model::Category::default()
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
    assert!(
        doc.discarded_imports.is_empty(),
        "the record outside the row is put back too"
    );
}

#[test]
fn an_edit_in_place_outside_the_row_is_refused_and_put_back() {
    let mut doc = with_contacts(vec![contact("a", "A")]);
    doc.categories.push(category("food", "Food"));
    let before = doc.clone();
    let snapshot = begin(&doc, CONTACTS);
    doc.contacts[0].name = "A2".into();
    doc.categories[0].name = Some("Renamed in place".into());
    let refused = finish(&mut doc, snapshot).expect_err("categories are outside");
    assert_eq!(refused.collections, [Collection::Categories]);
    assert!(doc == before, "the whole document is as before");
}

#[test]
fn a_change_to_the_paired_agents_or_the_switch_is_refused() {
    let mut doc = with_contacts(vec![contact("a", "A")]);
    let before = doc.clone();
    let snapshot = begin(&doc, CONTACTS);
    doc.agent_access.enabled = !doc.agent_access.enabled;
    doc.agents.push(kopek_model::PairedAgent {
        id: "agent-2".into(),
        name: "Invented".into(),
        public_key: "00".repeat(32),
        device_id: "device-1".into(),
        created_at: now().to_rfc3339(),
        last_seen: None,
        rights: kopek_model::AgentRights::default(),
        ask_every_change: false,
        revoked_at: None,
    });
    let refused = finish(&mut doc, snapshot).expect_err("never an agent's to change");
    assert_eq!(refused.local, ["agents", "agent_access"]);
    assert!(doc == before, "put back");
}

#[test]
fn a_failed_command_that_wrote_outside_its_row_leaves_nothing_behind() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts = vec![contact("a", "A")];
    vault.doc.categories.push(category("food", "Food"));
    vault.persist_now().expect("saved");
    let before = vault.doc.clone();
    let summary = as_agent(&mut vault, |vault| {
        vault.doc.contacts[0].name = "half done".into();
        vault.doc.categories[0].archived = true;
        vault.doc.categories.push(category("fun", "Fun"));
        vault
            .doc
            .settings
            .onboarding_skipped
            .push("invented".into());
        Err(crate::error::Error::InvalidInput("invented failure".into()))
    })
    .expect("finish");
    assert_eq!(summary.result, ChangeResult::RolledBack);
    let mut now = vault.doc.clone();
    now.agent_changes.clear();
    let left = serde_json::to_value(&now).expect("now");
    let right = serde_json::to_value(&before).expect("before");
    let differ: Vec<&String> = left
        .as_object()
        .expect("object")
        .iter()
        .filter(|(name, value)| right.get(name.as_str()) != Some(*value))
        .map(|(name, _)| name)
        .collect();
    assert!(
        differ.is_empty(),
        "every write of the failed command is put back: {differ:?}"
    );
    assert_eq!(journal(&vault.doc).len(), 1, "the history entry stays");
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

/// The key records and the network endpoints are no agent collection: a read
/// by name finds nothing, and a batch never touches them.
#[test]
fn device_credentials_are_no_agent_collection() {
    for name in ["crypto_exchange_keys", "crypto_networks", "exchanges"] {
        assert!(Collection::from_field(name).is_none(), "{name}");
        assert!(NOT_COLLECTIONS.contains(&name), "{name}");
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
        "operations in the row: copy {copied:?}, diff {diffed:?}, {} records",
        change.size()
    );
    assert_eq!(change.counts.changed, 1);

    // A contacts command on the same vault: the operations are outside the
    // row, copied whole and compared by equality (the in-place check).
    let started = std::time::Instant::now();
    let snapshot = begin(&doc, CONTACTS);
    let copied = started.elapsed();
    doc.contacts.push(contact("a", "A"));
    let started = std::time::Instant::now();
    let change = compare(&doc, &snapshot).expect("inside");
    let compared = started.elapsed();
    assert_eq!(change.counts.added, 1);
    let started = std::time::Instant::now();
    restore(&mut doc, snapshot);
    let put_back = started.elapsed();
    println!(
        "operations outside the row: copy {copied:?}, compare {compared:?}, put back {put_back:?}"
    );
    assert!(doc.contacts.is_empty());
}

#[test]
fn agent_compare_sees_the_change_and_take_back_leaves_no_trace() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    vault.doc.contacts.push(contact("a", "A"));
    vault.persist().expect("saved");
    let before = vault.doc.clone();
    let snapshot = begin_call(&mut vault, &call());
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

struct Quiet;
impl crate::service::SaveHook for Quiet {
    fn dirty(&self) {}
}

fn notice(key: &str) -> kopek_model::NoticeRecord {
    kopek_model::notice_at(
        kopek_model::NoticeCategory::Reminder,
        key.into(),
        "Invented",
        String::new(),
        None,
        "2026-12-01T07:00:00Z".into(),
        "2026-12-01T07:00:00Z".into(),
    )
}

/// A vault as the app has it: batched saves and a change tracker.
fn tracked_vault(dir: &tempfile::TempDir) -> Session {
    let mut vault = vault(dir);
    crate::usecases::sync::peer_sync::set_device(&mut vault, "device-1");
    vault.doc.contacts = vec![contact("a", "A")];
    vault.doc.notification_log = vec![notice("reminder:r1:1"), notice("reminder:r1:2")];
    vault.persist_now().expect("saved");
    vault.set_write_behind(Some(std::sync::Arc::new(Quiet)));
    assert!(vault.tracker.is_some(), "the save captured the tracker");
    vault
}

/// The keys the next save would stamp for sync (stamps them: call last).
fn pending_stamps(vault: &mut Session) -> Vec<String> {
    crate::usecases::sync::peer_sync::track_changes(vault).expect("track")
}

fn forget_a_notice(vault: &mut Session) -> crate::error::Result<()> {
    vault.transact(|tx| {
        tx.doc_mut()
            .notification_log
            .retain(|record| record.key != "reminder:r1:1");
        tx.forget_log_record("notification_log:reminder:r1:1".into());
        tx.doc_mut().contacts[0].name = "A2".into();
        Ok(())
    })
}

#[test]
fn a_put_back_leaves_no_sync_stamp_or_tombstone() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = tracked_vault(&dir);
    let sync_before = vault.doc.sync.clone();
    let announce_before = vault.announce.clone();
    let rolled_back = as_agent(&mut vault, |vault| {
        forget_a_notice(vault)?;
        Err(crate::error::Error::InvalidInput("invented failure".into()))
    })
    .expect("finish");
    assert_eq!(rolled_back.result, ChangeResult::RolledBack);
    assert_eq!(vault.doc.sync, sync_before, "no stamp, no tombstone");
    assert_eq!(vault.announce, announce_before, "nothing to announce");
    let pending = pending_stamps(&mut vault);
    assert!(
        pending.is_empty(),
        "the tracker sees the document as saved: {pending:?}"
    );
}

#[test]
fn a_kept_change_still_carries_its_tombstone_and_stamps() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = tracked_vault(&dir);
    let summary = as_agent_on(&mut vault, NOTICES_AND_CONTACTS, forget_a_notice).expect("finish");
    assert_eq!(summary.result, ChangeResult::Applied);
    assert!(
        vault
            .doc
            .sync
            .tombstones
            .contains_key("notification_log:reminder:r1:1"),
        "the deletion reaches the peers"
    );
    assert!(vault.announce.contains("notification_log:reminder:r1:1"));
    let pending = pending_stamps(&mut vault);
    assert!(
        pending.iter().any(|key| key.starts_with("contacts")),
        "the next save stamps the agent's edit against the kept tracker: {pending:?}"
    );
    assert!(
        vault
            .doc
            .sync
            .tombstones
            .contains_key("notification_log:reminder:r1:1"),
        "the next save keeps the tombstone"
    );
}

const NOTICES_AND_CONTACTS: &[Collection] = &[Collection::Contacts, Collection::NotificationLog];

fn as_agent_on(
    vault: &mut Session,
    touches: &'static [Collection],
    body: impl FnOnce(&mut Session) -> crate::error::Result<()>,
) -> crate::error::Result<ChangeSummary> {
    let call = AgentCall { touches, ..call() };
    let snapshot = begin_call(vault, &call);
    let failed = body(vault).is_err();
    finish_call(vault, &call, snapshot, failed, now())
}

fn filed_under(category: &str) -> kopek_model::Transaction {
    use kopek_model::{AssetRef, KindDetails, PriceStamp, TopupTx, Transaction, TxMeta};
    let mut meta = TxMeta::new("invented purchase");
    meta.categories = vec![category.into()];
    Transaction::Topup(TopupTx {
        parts: Vec::new(),
        distribution: None,
        meta,
        store_id: "store-1".into(),
        asset: AssetRef::fiat("USD", "US Dollar"),
        amount: kopek_base::Amount::parse("1").expect("amount"),
        fee: None,
        from: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
    })
}

const CATEGORIES_AND_CONTACTS: &[Collection] = &[Collection::Categories, Collection::Contacts];

#[test]
fn undo_keeps_an_added_record_the_owner_uses_since() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    let category_key = "0b5e6f1c-invented-category";
    let summary = as_agent_on(&mut vault, CATEGORIES_AND_CONTACTS, |vault| {
        vault.doc.categories.push(category(category_key, "Hobby"));
        vault.doc.contacts.push(contact("c-unused", "Nobody"));
        Ok(())
    })
    .expect("finish");
    // The owner files an operation under the agent's category afterwards.
    vault.doc.transactions.push(filed_under(category_key));

    let report = undo(&mut vault, &summary.change_id.expect("id"), now()).expect("undo");
    let kept = ("categories".to_string(), category_key.to_string());
    assert_eq!(report.still_used, std::slice::from_ref(&kept));
    assert_eq!(report.left, [kept]);
    assert_eq!(report.restored, 1, "the unused contact goes");
    assert!(
        vault
            .doc
            .categories
            .iter()
            .any(|item| item.key == category_key)
    );
    assert!(vault.doc.contacts.is_empty());
}

#[test]
fn undo_removes_an_added_record_named_only_by_the_change_itself() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    let category_key = "7c1d-invented-category";
    let touches: &'static [Collection] = &[Collection::Categories, Collection::Transactions];
    let summary = as_agent_on(&mut vault, touches, |vault| {
        vault.doc.categories.push(category(category_key, "Hobby"));
        vault.doc.transactions.push(filed_under(category_key));
        Ok(())
    })
    .expect("finish");
    let report = undo(&mut vault, &summary.change_id.expect("id"), now()).expect("undo");
    assert!(report.still_used.is_empty(), "{report:?}");
    assert_eq!(report.restored, 2);
    assert!(
        vault
            .doc
            .categories
            .iter()
            .all(|item| item.key != category_key)
    );
    assert!(vault.doc.transactions.is_empty());
}

#[test]
fn a_change_over_the_record_bound_keeps_counts_and_has_no_undo() {
    let dir = tempfile::tempdir().expect("dir");
    let mut vault = vault(&dir);
    let summary = as_agent(&mut vault, |vault| {
        vault.doc.contacts = (0..=MAX_CHANGE_RECORDS)
            .map(|index| contact(&format!("c{index}"), "Invented"))
            .collect();
        Ok(())
    })
    .expect("finish");
    let change_id = summary.change_id.expect("an entry");
    let entry = &vault.doc.agent_changes[0];
    assert!(entry.records.is_empty(), "no records past the bound");
    assert_eq!(entry.counts.added as usize, MAX_CHANGE_RECORDS + 1);
    assert_eq!(
        undo_refusal(&vault.doc, &change_id),
        Some(UndoRefusal::NotUndoable)
    );
    let line = &pairing::owner_journal(&vault.doc)[0];
    assert_eq!(line.change_id, None, "the window offers no «Отменить»");
    assert_eq!(line.undoable_change(), None);

    let within = as_agent(&mut vault, |vault| {
        vault
            .doc
            .contacts
            .truncate(MAX_CHANGE_RECORDS + 1 - MAX_CHANGE_RECORDS);
        Ok(())
    })
    .expect("finish")
    .change_id
    .expect("an entry");
    assert_eq!(
        undo_refusal(&vault.doc, &within),
        None,
        "at the bound it is kept"
    );
}
