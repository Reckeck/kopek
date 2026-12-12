use crate::commands::State;

use kopek_model::CategorizationRule;
use kopek_model::Category;
use kopek_model::ChildrenOnDelete;
use kopek_money::categories::categorization_rules;
use kopek_money::category_removal::CategoryRemoval;
use kopek_usecases::ipc_contract::{
    CreateCategoryInput, CreateRuleInput, MoveCategoryInput, SetCategoryLookInput,
    UpdateCategoryInput, UpdateRuleInput,
};
use kopek_usecases::usecases::household::categories::{self, PeriodRuleChange};
use kopek_usecases::usecases::money::rebase::rebase_category_input;

use crate::commands::AppState;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

#[tauri::command]
pub async fn list_categories(state: State<'_, AppState>) -> Result<Vec<Category>, IpcError> {
    with_vault(&state, |vault| Ok(vault.doc.categories.clone()))
}

#[tauri::command]
pub async fn create_category(
    input: CreateCategoryInput,
    state: State<'_, AppState>,
) -> Result<Category, IpcError> {
    with_vault_mut(&state, |vault| {
        categories::create_category_in(
            vault,
            input.key.as_deref(),
            &input.name,
            input.group,
            input.period_rule,
            input.parent.as_deref(),
        )
    })
}

#[tauri::command]
pub async fn update_category(
    input: UpdateCategoryInput,
    state: State<'_, AppState>,
) -> Result<Category, IpcError> {
    with_vault_mut(&state, |vault| {
        let input = rebase_category_input(&vault.doc, input)?;
        categories::update_category_ruled(
            vault,
            &input.key,
            input.name.as_deref(),
            input.group,
            (input.essential, input.passive),
            PeriodRuleChange::parse(input.period_rule, input.clear_period_rule)?,
        )
    })
}

/// The icon and its colour of a category, replaced as given.
#[tauri::command]
pub async fn set_category_look(
    input: SetCategoryLookInput,
    state: State<'_, AppState>,
) -> Result<Category, IpcError> {
    with_vault_mut(&state, |vault| {
        categories::set_category_look(vault, &input.key, input.icon, input.color)
    })
}

#[tauri::command]
pub async fn archive_category(
    key: String,
    archived: bool,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        categories::archive_category(vault, &key, archived)
    })
}

#[tauri::command]
pub async fn move_category(
    input: MoveCategoryInput,
    state: State<'_, AppState>,
) -> Result<Category, IpcError> {
    with_vault_mut(&state, |vault| {
        categories::move_category(vault, &input.key, input.parent.as_deref())
    })
}

/// `children` is needed for a category with subcategories: `lift` or `merge`;
/// `reassign_to` takes the operations, rules, limits and utility lines of the
/// deleted category (required when it has any). Returns what «Отменить» sends
/// to `restore_category`.
#[tauri::command]
pub async fn delete_category(
    key: String,
    children: Option<ChildrenOnDelete>,
    reassign_to: Option<String>,
    state: State<'_, AppState>,
) -> Result<CategoryRemoval, IpcError> {
    with_vault_mut(&state, |vault| {
        categories::delete_category_tree(vault, &key, children, reassign_to.as_deref())
    })
}

/// The undo of `delete_category`.
#[tauri::command]
pub async fn restore_category(
    removal: CategoryRemoval,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| categories::restore_category(vault, removal))
}

#[tauri::command]
pub async fn list_categorization_rules(
    state: State<'_, AppState>,
) -> Result<Vec<CategorizationRule>, IpcError> {
    with_vault(&state, |vault| Ok(categorization_rules(&vault.doc)))
}

#[tauri::command]
pub async fn create_categorization_rule(
    input: CreateRuleInput,
    state: State<'_, AppState>,
) -> Result<CategorizationRule, IpcError> {
    with_vault_mut(&state, |vault| {
        categories::create_categorization_rule(vault, &input.pattern, &input.category)
    })
}

#[tauri::command]
pub async fn update_categorization_rule(
    input: UpdateRuleInput,
    state: State<'_, AppState>,
) -> Result<CategorizationRule, IpcError> {
    with_vault_mut(&state, |vault| {
        categories::update_categorization_rule(
            vault,
            &input.id,
            &input.pattern,
            &input.category,
            input.active,
        )
    })
}

#[tauri::command]
pub async fn delete_categorization_rule(
    id: String,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        categories::delete_categorization_rule(vault, &id)
    })
}

#[tauri::command]
pub async fn reorder_categorization_rules(
    ids: Vec<String>,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        categories::reorder_categorization_rules(vault, &ids)
    })
}

ipc_commands!(categories_commands, CATEGORIES_NAMES, commands::categories: [list_categories, create_category, update_category, set_category_look, archive_category, move_category, delete_category, restore_category, list_categorization_rules, create_categorization_rule, update_categorization_rule, delete_categorization_rule, reorder_categorization_rules]);
