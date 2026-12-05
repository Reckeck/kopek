//! Moving rent to another room of the company, in one transaction, and taking it back.

use crate::error::{Error, Result};
use crate::household::property_links::item_payments;
use crate::household::utilities::{
    RentMoveInput, RentMovePreview, plan_rent_move, preview_rent_move, retarget_rent_automation,
    utility_item,
};
use crate::model::planning::UtilityItem;
use crate::service::Session;

/// What a move wrote: both rooms, and the old one as it was, to take the move back.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RentMoveResult {
    pub old: UtilityItem,
    pub new: UtilityItem,
    pub previous: UtilityItem,
}

/// The credit and the first payment a move would give, for the form.
pub fn preview_move(vault: &Session, input: &RentMoveInput, zone: &str) -> Result<RentMovePreview> {
    preview_rent_move(&vault.books(), input, zone)
}

/// End the old room the day before `move_date`, start the new one, credit the unused days
/// and carry the automation over.
pub fn move_rent(vault: &mut Session, input: &RentMoveInput, zone: &str) -> Result<RentMoveResult> {
    let previous = utility_item(&vault.doc, &input.item_id)?.clone();
    let plan = plan_rent_move(
        &vault.books(),
        input,
        zone,
        uuid::Uuid::new_v4().to_string(),
    )?;
    vault.transact(|tx| {
        let old = plan.old.clone();
        tx.collection::<UtilityItem>()
            .update(&old.id.clone(), |stored| {
                *stored = old.clone();
                old
            })?;
        tx.collection::<UtilityItem>().insert(plan.new.clone())?;
        if let Some(automation_id) = &plan.automation_id {
            retarget_rent_automation(tx.doc_mut(), automation_id, &plan.new);
        }
        Ok(RentMoveResult {
            old: plan.old,
            new: plan.new,
            previous,
        })
    })
}

/// Take a move back: the new room goes (refused once it has payments), the old one returns
/// as `previous` and its automation with it.
pub fn undo_rent_move(vault: &mut Session, previous: UtilityItem, new_id: &str) -> Result<()> {
    let new = utility_item(&vault.doc, new_id)?;
    if item_payments(&vault.doc, new).next().is_some() {
        return Err(Error::InvalidInput(
            "the new room already has payments".into(),
        ));
    }
    vault.transact(|tx| {
        tx.collection::<UtilityItem>().remove(new_id)?;
        let restored = previous.clone();
        tx.collection::<UtilityItem>()
            .update(&previous.id, |stored| {
                *stored = restored;
                previous.clone()
            })?;
        if let crate::model::planning::UtilityKind::Housing {
            automation_id: Some(automation_id),
            ..
        } = &previous.kind
        {
            retarget_rent_automation(tx.doc_mut(), automation_id, &previous);
        }
        Ok(())
    })
}
