//! The product directory (purchase-items W2): thin wrappers over `usecases::money::products` and the pure reads of
//! `kopek_money::products`.

use tauri::AppHandle;

use kopek_base::calendar::now_secs;
use kopek_model::Product;
use kopek_money::products::{
    self as product_reads, LastPurchaseList, ProductDetail, ProductSuggestion,
};
use kopek_reports::personal_inflation::PersonalInflation;
use kopek_reports::product_spending::ProductsSpending;
use kopek_usecases::ipc_contract::{
    LastPurchaseListInput, MergeProductsInput, MergedProducts, PersonalInflationInput,
    ProductDraft, ProductsSpendingInput, SuggestProductsInput, TopProductsInput,
    UpdateProductInput, UpdatedProduct,
};
use kopek_usecases::usecases::money::products;

use crate::commands::app_settings::current_zone;
use crate::commands::{AppState, State};
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// Rows a combobox or the chips show when the call names no limit.
const DEFAULT_LIMIT: u32 = 8;

/// The directory, archived products included (the screen filters).
#[tauri::command]
pub async fn list_products(state: State<'_, AppState>) -> Result<Vec<Product>, IpcError> {
    with_vault(&state, |vault| Ok(vault.doc.products.clone()))
}

/// A new product; a name already there returns that product. Free lines titled so point at it.
#[tauri::command]
pub async fn create_product(
    input: ProductDraft,
    state: State<'_, AppState>,
) -> Result<Product, IpcError> {
    with_vault_mut(&state, |vault| products::create_product(vault, input))
}

/// Rename, unit, default category, archive; a new name takes the free lines titled so. Answers with the product and the
/// token `undo_store_change` takes.
#[tauri::command]
pub async fn update_product(
    input: UpdateProductInput,
    state: State<'_, AppState>,
) -> Result<UpdatedProduct, IpcError> {
    with_vault_mut(&state, |vault| products::update_product(vault, input))
}

/// Move every line of `from` to `into` and remove `from`; answers with `into` and the token
/// `undo_store_change` takes to bring `from` and its lines back.
#[tauri::command]
pub async fn merge_products(
    input: MergeProductsInput,
    state: State<'_, AppState>,
) -> Result<MergedProducts, IpcError> {
    with_vault_mut(&state, |vault| {
        products::merge_products(vault, &input.from, &input.into)
    })
}

/// Remove a product; its lines stay with their titles. Answers with the token `undo_store_change` takes to bring the
/// product and its lines back.
#[tauri::command]
pub async fn delete_product(id: String, state: State<'_, AppState>) -> Result<String, IpcError> {
    with_vault_mut(&state, |vault| products::delete_product(vault, &id))
}

/// An old free title becomes a product; every line with that exact title points at it.
#[tauri::command]
pub async fn adopt_product_title(
    input: ProductDraft,
    state: State<'_, AppState>,
) -> Result<Product, IpcError> {
    with_vault_mut(&state, |vault| products::adopt_title(vault, input))
}

/// The combobox of «Что купили».
#[tauri::command]
pub async fn suggest_products(
    input: SuggestProductsInput,
    state: State<'_, AppState>,
) -> Result<Vec<ProductSuggestion>, IpcError> {
    with_vault(&state, |vault| {
        Ok(product_reads::suggest_products(
            &vault.doc,
            &input.query,
            &input.price_currency,
            input.category_id.as_deref().filter(|key| !key.is_empty()),
            input.limit.unwrap_or(DEFAULT_LIMIT) as usize,
        ))
    })
}

/// «Как в прошлый раз»: the lines of the last purchase at the payee, else in the category.
#[tauri::command]
pub async fn get_last_purchase_list(
    input: LastPurchaseListInput,
    state: State<'_, AppState>,
) -> Result<Option<LastPurchaseList>, IpcError> {
    with_vault(&state, |vault| {
        Ok(products::last_purchase_list(vault, &input))
    })
}

/// The most bought products of a category in the last 90 days.
#[tauri::command]
pub async fn get_top_products(
    input: TopProductsInput,
    state: State<'_, AppState>,
) -> Result<Vec<ProductSuggestion>, IpcError> {
    with_vault(&state, |vault| {
        Ok(product_reads::top_products(
            &vault.doc,
            &input.category_id,
            &input.price_currency,
            input.limit.unwrap_or(DEFAULT_LIMIT) as usize,
            now_secs(),
        ))
    })
}

/// «Товары» of a budget category in a month, in the budget currency.
#[tauri::command]
pub async fn get_products_spending(
    input: ProductsSpendingInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ProductsSpending, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        products::products_spending(vault, &input, &zone)
    })
}

/// «Моя инфляция»: the index of what the user buys over the 12 month steps ending in the month, per currency.
#[tauri::command]
pub async fn get_personal_inflation(
    input: PersonalInflationInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<PersonalInflation, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        products::personal_inflation(vault, &input, &zone)
    })
}

/// The product page: price history per currency and the places.
#[tauri::command]
pub async fn get_product_detail(
    id: String,
    state: State<'_, AppState>,
) -> Result<ProductDetail, IpcError> {
    with_vault(&state, |vault| {
        product_reads::product_detail(&vault.doc, &id)
    })
}

ipc_commands!(products_commands, PRODUCTS_NAMES, commands::products: [list_products, create_product, update_product, merge_products, delete_product, adopt_product_title, suggest_products, get_last_purchase_list, get_top_products, get_products_spending, get_personal_inflation, get_product_detail]);
