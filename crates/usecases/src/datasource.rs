//! Own data sources (page elements, JSON, CSV, XLSX): the facade of `kopek-net`.

pub use kopek_model::Extracted;
pub use kopek_net::{PreviewKind, SourcePreview, extract, parse_date_label, parse_number, preview};
