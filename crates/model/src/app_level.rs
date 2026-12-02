//! Interface levels and modules (spec app-levels D5): the answer for a vault file from before the
//! setting existed. Pure, so the rule lives in one place and is tested without a session.

use crate::taxes::TaxSettings;
use crate::vault::{UiLevel, VaultDoc};

/// Whether the vault holds data of the «Бизнес» module: a tax setting, a tagged tax payment, a tax
/// export, a document or template, or a business account.
fn has_business_data(doc: &VaultDoc) -> bool {
    doc.taxes != TaxSettings::default()
        || !doc.tax_exports.is_empty()
        || !doc.documents.is_empty()
        || !doc.document_templates.is_empty()
        || doc.stores.iter().any(|store| store.business)
        || doc.transactions.iter().any(|tx| {
            tx.meta()
                .tax
                .as_ref()
                .is_some_and(|tax| tax.payment.is_some())
        })
}

/// Whether the vault holds data of the «Имущество» module: a utility, a meter reading, or a property
/// store (a vehicle is a property store with a car).
fn has_property_data(doc: &VaultDoc) -> bool {
    !doc.utility_items.is_empty()
        || !doc.meter_readings.is_empty()
        || doc
            .stores
            .iter()
            .any(|store| store.kind == crate::store::StoreKind::Property)
}

/// Settle the level and the modules of a vault opened for the first time since they exist: a vault
/// with no `ui_level` becomes `Advanced`, each module on exactly when the vault has data of it. A
/// vault that already has a level is left alone, so the result never changes by itself later.
/// Returns whether the doc changed.
pub fn settle_app_level(doc: &mut VaultDoc) -> bool {
    if doc.settings.ui_level.is_some() {
        return false;
    }
    doc.settings.ui_level = Some(UiLevel::Advanced);
    doc.settings.business_module_off = !has_business_data(doc);
    doc.settings.property_module_off = !has_property_data(doc);
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{Store, StoreKind};
    use crate::taxes::TaxRegime;
    use crate::vault::Settings;

    /// A vault file written before the levels: the three fields are not in it.
    fn old_settings_json() -> serde_json::Value {
        let mut json = serde_json::to_value(Settings::default()).unwrap();
        let object = json.as_object_mut().unwrap();
        for field in ["ui_level", "business_module_off", "property_module_off"] {
            object.remove(field);
        }
        json
    }

    fn old_vault() -> VaultDoc {
        VaultDoc {
            settings: serde_json::from_value(old_settings_json()).unwrap(),
            ..VaultDoc::default()
        }
    }

    #[test]
    fn a_file_without_the_fields_reads_as_absent_not_simple() {
        let settings: Settings = serde_json::from_value(old_settings_json()).unwrap();
        assert_eq!(settings.ui_level, None);
        assert!(!settings.business_module_off && !settings.property_module_off);
    }

    #[test]
    fn a_new_vault_is_simple_with_the_modules_off() {
        let settings = Settings::default();
        assert_eq!(settings.ui_level, Some(UiLevel::Simple));
        assert!(settings.business_module_off && settings.property_module_off);
        let mut doc = VaultDoc::default();
        assert!(!settle_app_level(&mut doc), "nothing to settle");
        assert_eq!(doc.settings.ui_level, Some(UiLevel::Simple));
    }

    #[test]
    fn an_old_empty_vault_opens_advanced_with_both_modules_off() {
        let mut doc = old_vault();
        assert!(settle_app_level(&mut doc));
        assert_eq!(doc.settings.ui_level, Some(UiLevel::Advanced));
        assert!(doc.settings.business_module_off);
        assert!(doc.settings.property_module_off);
    }

    #[test]
    fn business_data_turns_the_business_module_on() {
        let mut taxed = old_vault();
        taxed.taxes.regime = TaxRegime::Npd;
        let mut business_account = old_vault();
        business_account.stores.push(Store {
            business: true,
            ..Store::default()
        });
        for mut doc in [taxed, business_account] {
            settle_app_level(&mut doc);
            assert!(!doc.settings.business_module_off);
            assert!(doc.settings.property_module_off, "no property data");
        }
    }

    #[test]
    fn property_data_turns_the_property_module_on() {
        let mut flat = old_vault();
        flat.stores.push(Store {
            kind: StoreKind::Property,
            ..Store::default()
        });
        settle_app_level(&mut flat);
        assert!(!flat.settings.property_module_off);
        assert!(flat.settings.business_module_off, "no business data");
    }

    #[test]
    fn the_answer_is_written_once_and_stays() {
        let mut doc = old_vault();
        assert!(settle_app_level(&mut doc));
        doc.settings.ui_level = Some(UiLevel::Simple);
        doc.stores.push(Store {
            kind: StoreKind::Property,
            ..Store::default()
        });
        assert!(
            !settle_app_level(&mut doc),
            "a vault with a level is not read again"
        );
        assert!(doc.settings.property_module_off);
    }

    #[test]
    fn the_settings_round_trip_in_json_and_messagepack() {
        let settings = Settings {
            ui_level: Some(UiLevel::Advanced),
            business_module_off: true,
            ..Settings::default()
        };
        let json = serde_json::to_string(&settings).unwrap();
        assert!(json.contains("\"ui_level\":\"advanced\""));
        assert_eq!(serde_json::from_str::<Settings>(&json).unwrap(), settings);
        let packed = rmp_serde::to_vec_named(&settings).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<Settings>(&packed).unwrap(),
            settings
        );
        let absent = Settings {
            ui_level: None,
            ..Settings::default()
        };
        let packed = rmp_serde::to_vec_named(&absent).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<Settings>(&packed).unwrap().ui_level,
            None
        );
    }
}
