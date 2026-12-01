//! Own document templates (T140, ADR 08 §5): duplicated from a pack template, edited block by block; every save adds
//! a version, none is rewritten. A block the pack locks is never hidden or dropped.

use crate::error::{Error, Result};
use crate::model::vault::now_iso;
use crate::service::Session;
use kopek_household::document_packs::{DocumentPack, document_pack, pack_blocks};
use kopek_model::{
    BlockKind, DocumentKind, DocumentTemplate, TemplateBlock, TemplateRef, TemplateVersion,
};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn pack_of(id: &str) -> Result<DocumentPack> {
    document_pack(id).ok_or_else(|| invalid(&format!("no pack {id}")))
}

fn template(vault: &Session, id: &str) -> Result<DocumentTemplate> {
    vault
        .doc
        .document_templates
        .iter()
        .find(|item| item.id == id && !item.archived)
        .cloned()
        .ok_or_else(|| Error::NotFound(format!("template {id}")))
}

/// Locked blocks of the pack must all be there and shown; no block twice.
fn checked_blocks(pack: &DocumentPack, kind: DocumentKind, blocks: &[TemplateBlock]) -> Result<()> {
    let (_, locked) = pack_blocks(pack, kind);
    for required in locked {
        if !blocks
            .iter()
            .any(|block| block.kind == required && !block.hidden)
        {
            return Err(invalid("a block the country pack requires stays shown"));
        }
    }
    let mut seen: Vec<BlockKind> = Vec::new();
    for block in blocks {
        if seen.contains(&block.kind) {
            return Err(invalid("a block is in a template once"));
        }
        seen.push(block.kind);
    }
    Ok(())
}

/// «Дублировать шаблон страны»: an own template whose version 1 is the pack template of `kind`.
pub fn duplicate_pack_template(
    vault: &mut Session,
    pack_id: &str,
    kind: DocumentKind,
    name: &str,
) -> Result<DocumentTemplate> {
    let pack = pack_of(pack_id)?;
    let name = name.trim();
    if name.is_empty() {
        return Err(invalid("a template has a name"));
    }
    let (blocks, _) = pack_blocks(&pack, kind);
    let now = now_iso();
    let item = DocumentTemplate {
        id: uuid::Uuid::new_v4().to_string(),
        name: name.to_owned(),
        kind,
        pack: pack.id.clone(),
        base: Some(TemplateRef {
            id: format!("{}/{}", pack.id, kind_key(kind)),
            version: pack.version,
        }),
        versions: vec![TemplateVersion {
            version: 1,
            blocks,
            created_at: now.clone(),
        }],
        archived: false,
        created_at: now,
    };
    vault.transact(|tx| {
        tx.collection::<DocumentTemplate>().insert(item.clone())?;
        Ok(item)
    })
}

fn kind_key(kind: DocumentKind) -> &'static str {
    match kind {
        DocumentKind::Invoice => "invoice",
        DocumentKind::Act => "act",
        DocumentKind::Contract => "contract",
        DocumentKind::Addendum => "addendum",
        DocumentKind::Own => "own",
    }
}

/// Save the edited blocks as the next version.
pub fn save_template_version(
    vault: &mut Session,
    id: &str,
    blocks: Vec<TemplateBlock>,
) -> Result<DocumentTemplate> {
    let item = template(vault, id)?;
    checked_blocks(&pack_of(&item.pack)?, item.kind, &blocks)?;
    if item.latest().is_some_and(|latest| latest.blocks == blocks) {
        return Ok(item);
    }
    let version = TemplateVersion {
        version: item.next_version(),
        blocks,
        created_at: now_iso(),
    };
    vault.transact(|tx| {
        tx.collection::<DocumentTemplate>().update(id, |stored| {
            stored.versions.push(version);
            stored.clone()
        })
    })
}

/// «Вернуть как в шаблоне страны» for one block: the pack's block in its place (or appended), saved as a version.
pub fn reset_template_block(
    vault: &mut Session,
    id: &str,
    kind: BlockKind,
) -> Result<DocumentTemplate> {
    let item = template(vault, id)?;
    let pack = pack_of(&item.pack)?;
    let (pack_blocks, _) = pack_blocks(&pack, item.kind);
    let original = pack_blocks
        .into_iter()
        .find(|block| block.kind == kind)
        .ok_or_else(|| invalid("the country template has no such block"))?;
    let mut blocks = item
        .latest()
        .map(|latest| latest.blocks.clone())
        .unwrap_or_default();
    match blocks.iter_mut().find(|block| block.kind == kind) {
        Some(block) => *block = original,
        None => blocks.push(original),
    }
    save_template_version(vault, id, blocks)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::service::test_support::*;
    use kopek_model::BlockCondition;

    #[test]
    fn documents_an_own_template_grows_by_versions_and_keeps_the_locked_blocks() {
        let (_dir, mut vault) = empty_vault();
        let own =
            duplicate_pack_template(&mut vault, "eu", DocumentKind::Invoice, "Счёт · ЕС").unwrap();
        assert_eq!(own.versions.len(), 1);
        assert_eq!(own.base.as_ref().unwrap().id, "eu/invoice");

        let mut blocks = own.latest().unwrap().blocks.clone();
        let terms = blocks
            .iter_mut()
            .find(|block| block.kind == BlockKind::Terms)
            .unwrap();
        terms.text = "Payment within 14 days.".into();
        terms.condition = Some(BlockCondition::HasVat);
        let second = save_template_version(&mut vault, &own.id, blocks.clone()).unwrap();
        assert_eq!(second.latest().unwrap().version, 2);
        assert_eq!(
            save_template_version(&mut vault, &own.id, blocks.clone())
                .unwrap()
                .versions
                .len(),
            2,
            "no change, no version"
        );

        let mut hidden_lines = blocks.clone();
        hidden_lines
            .iter_mut()
            .find(|block| block.kind == BlockKind::Lines)
            .unwrap()
            .hidden = true;
        assert!(
            save_template_version(&mut vault, &own.id, hidden_lines).is_err(),
            "locked"
        );
        let mut twice = blocks.clone();
        twice.push(TemplateBlock::shown(BlockKind::Footer));
        assert!(save_template_version(&mut vault, &own.id, twice).is_err());

        let reset = reset_template_block(&mut vault, &own.id, BlockKind::Terms).unwrap();
        let back = reset.latest().unwrap();
        assert_eq!(back.version, 3);
        assert!(
            back.blocks
                .iter()
                .any(|block| block.kind == BlockKind::Terms && block.text.is_empty())
        );
        assert_eq!(
            reset.versions[1].blocks, blocks,
            "version 2 stays as it was"
        );
    }

    #[test]
    fn documents_an_unknown_pack_or_a_blank_name_is_refused() {
        let (_dir, mut vault) = empty_vault();
        assert!(duplicate_pack_template(&mut vault, "xx", DocumentKind::Invoice, "X").is_err());
        assert!(duplicate_pack_template(&mut vault, "ru", DocumentKind::Invoice, " ").is_err());
    }
}
