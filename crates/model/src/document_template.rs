//! Document templates (redesign v3.6, ADR 08 §5): blocks, not free text. Pack templates ship in the app
//! (`kopek-household::document_packs`); own templates are vault records with append-only versions.

use serde::{Deserialize, Serialize};

use crate::document::{DocumentKind, TemplateRef};

/// A block of a template, in print order by default.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BlockKind {
    Header,
    Parties,
    Lines,
    Totals,
    /// The EU reverse-charge line (v36-q5).
    ReverseCharge,
    Terms,
    Signatures,
    Footer,
}

/// When a block shows; the set is fixed, the user picks one (ADR 08 §5).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BlockCondition {
    /// «если клиент из ЕС».
    ClientEu,
    /// «если есть НДС».
    HasVat,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TemplateBlock {
    pub kind: BlockKind,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub condition: Option<BlockCondition>,
    /// The block's own words (terms, a footer note); fields are `{issuer.tax_id}` paths from the picker.
    #[serde(default)]
    pub text: String,
}

impl TemplateBlock {
    pub fn shown(kind: BlockKind) -> Self {
        Self {
            kind,
            hidden: false,
            condition: None,
            text: String::new(),
        }
    }
}

/// One saved state of an own template; a document pins it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TemplateVersion {
    pub version: u32,
    pub blocks: Vec<TemplateBlock>,
    pub created_at: String,
}

/// An own template: duplicated from a pack template or new; edits add versions, none is rewritten.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct DocumentTemplate {
    pub id: String,
    pub name: String,
    pub kind: DocumentKind,
    /// The pack whose required fields it is checked against (`ru`, `eu`).
    pub pack: String,
    /// The pack template it was duplicated from, for «Вернуть как в шаблоне страны».
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub base: Option<TemplateRef>,
    pub versions: Vec<TemplateVersion>,
    #[serde(default)]
    pub archived: bool,
    pub created_at: String,
}

impl DocumentTemplate {
    /// The newest version; of two with one number (saved on two devices), the later saved.
    pub fn latest(&self) -> Option<&TemplateVersion> {
        self.versions.iter().max_by(|left, right| {
            (left.version, &left.created_at).cmp(&(right.version, &right.created_at))
        })
    }

    pub fn next_version(&self) -> u32 {
        self.versions
            .iter()
            .map(|version| version.version)
            .max()
            .unwrap_or(0)
            + 1
    }
}
