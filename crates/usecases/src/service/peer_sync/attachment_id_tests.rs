//! An attachment id names a file on disk, so one that is not a canonical UUID
//! (`../x`) is refused when it arrives from a peer or from the JSON editor.

use super::tests::{settle, two_devices};
use super::*;
use crate::household::contacts::ContactDraft;
use crate::model::attachment::{Attachment, AttachmentKind};
use crate::model::contact::ContactKind;
use crate::model::entity_ref::{EntityKind, EntityRef};

const HOSTILE: [&str; 4] = ["../x", "..", "a/b", "ATT-1"];

fn attachment(id: &str) -> Attachment {
    Attachment {
        id: id.into(),
        owner: EntityRef::new(EntityKind::Tx, "t1"),
        kind: AttachmentKind::File,
        title: "x".into(),
        url: None,
        mime: None,
        size: 1,
        sha256: None,
        created_at: "2026-01-01T00:00:00Z".into(),
        removed_at: None,
    }
}

fn peer() -> PeerRef {
    PeerRef {
        device_id: "right-id".into(),
        name: "right".into(),
    }
}

#[test]
fn a_synced_attachment_with_a_path_for_an_id_is_skipped_and_the_rest_applies() {
    for id in HOSTILE {
        let (_dir, mut left, mut right) = two_devices();
        settle(&mut left, &mut right);
        crate::usecases::household::contacts::create_contact(
            &mut right,
            ContactDraft {
                name: "Good".into(),
                kind: ContactKind::Person,
                note: String::new(),
                accounts: Vec::new(),
                group: String::new(),
                company: None,
                person: None,
                exchanger: None,
            },
        )
        .unwrap();
        right.doc.attachments.push(attachment(id));
        peer_sync::track_changes(&mut right).unwrap();
        let mine = crate::usecases::sync::read::sync_manifest(&mut left, None).unwrap();
        let theirs = crate::usecases::sync::read::sync_manifest(&mut right, None).unwrap();
        let (wanted, _) = crate::usecases::sync::read::sync_diff(&left, &mine, &theirs);
        let incoming = crate::usecases::sync::read::sync_records(&mut right, &wanted).unwrap();
        assert!(!incoming.is_empty(), "{id}: the record travels");
        let applied = peer_sync::sync_apply(&mut left, &incoming, &peer())
            .unwrap()
            .expect("the good record applied");
        assert_eq!(applied.skipped, vec![format!("attachments:{id}")], "{id}");
        assert!(left.doc.attachments.is_empty(), "{id}");
        assert!(
            left.doc.contacts.iter().any(|item| item.name == "Good"),
            "{id}: the rest of the batch applied"
        );
    }
}

#[test]
fn a_json_edit_with_a_path_for_an_attachment_id_is_refused() {
    for id in HOSTILE {
        let (_dir, mut left, _right) = two_devices();
        let base = left.doc.clone();
        let mut edited = base.clone();
        edited.attachments.push(attachment(id));
        let result = left.apply_document_edit(&base, edited);
        assert!(
            matches!(result, Err(crate::error::Error::InvalidInput(_))),
            "{id}: {result:?}"
        );
        assert!(left.doc.attachments.is_empty(), "{id}");
    }
}

#[test]
fn a_json_edit_with_a_canonical_attachment_id_applies() {
    let (_dir, mut left, _right) = two_devices();
    let base = left.doc.clone();
    let mut edited = base.clone();
    let id = uuid::Uuid::new_v4().to_string();
    edited.attachments.push(attachment(&id));
    left.apply_document_edit(&base, edited).unwrap();
    assert_eq!(left.doc.attachments.len(), 1);
}
