//! A rented home with its rent in one step (owner 07.12: the rent is entered once).

use crate::error::Result;
use crate::household::utilities::UtilityDraft;
use crate::model::planning::UtilityItem;
use crate::model::store::Store;
use crate::service::{Session, StoreExtras};

/// The home and the rent created together.
#[derive(Debug, Clone)]
pub struct RentedHome {
    pub store: Store,
    pub rent: UtilityItem,
}

/// Create a property and its rent item: both or neither. The rent's
/// `property_id` is the new home, whatever the draft says. A rent the rules
/// refuse takes the home out again, so a failed creation leaves nothing behind.
pub fn create_rented_home(
    vault: &mut Session,
    form: (&str, &str, &str),
    extras: StoreExtras,
    rent: UtilityDraft,
) -> Result<RentedHome> {
    let store = crate::usecases::money::property_purchase::create_property_with_purchase(
        vault, form, extras, None,
    )?;
    let draft = UtilityDraft {
        property_id: store.id.clone(),
        ..rent
    };
    match super::utilities::create_utility_item(vault, draft) {
        Ok(rent) => Ok(RentedHome { store, rent }),
        Err(err) => {
            crate::usecases::money::stores::take_back_new_store(vault, &store.id)?;
            Err(err)
        }
    }
}
