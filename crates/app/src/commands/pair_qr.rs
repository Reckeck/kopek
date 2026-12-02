//! Pairing by QR (docs/sync/pairing.md, docs/sync/transfer.md): show a
//! one-time code, read one, connect to the device it names. The work is in
//! `crate::sync::qr_session`; the payload string never crosses this boundary.

use kopek_usecases::ipc_contract::security::BiometricPurpose;
use kopek_usecases::ipc_contract::{PairQrConnectInput, PairQrPurpose, PairQrView, PairTarget};
use tauri::AppHandle;

use crate::commands::security::biometric::presence_of;
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;
use crate::sync::qr_session;

/// Open the window and draw its QR; the typed code comes with it.
#[tauri::command]
pub async fn pair_qr_start(app: AppHandle, purpose: PairQrPurpose) -> Result<PairQrView, IpcError> {
    crate::commands::sandbox::refuse_app(&app, "pairing a device")?;
    qr_session::start(&app, purpose)
        .await
        .map_err(IpcError::from)
}

/// The screen of `purpose` closed: its window stops taking connections.
#[tauri::command]
pub async fn pair_qr_cancel(app: AppHandle, purpose: PairQrPurpose) -> Result<(), IpcError> {
    qr_session::cancel_all(&app, purpose);
    Ok(())
}

/// Read a scanned string (untrusted) for the flow of the screen: no connection yet.
#[tauri::command]
pub async fn pair_qr_scan(
    app: AppHandle,
    text: String,
    purpose: PairQrPurpose,
) -> Result<PairTarget, IpcError> {
    crate::commands::sandbox::refuse_app(&app, "pairing a device")?;
    let text = zeroize::Zeroizing::new(text);
    qr_session::scan(&app, &text, purpose).map_err(IpcError::from)
}

/// "Continue" on the confirmation of the scanned device.
#[tauri::command]
pub async fn pair_qr_connect(app: AppHandle, input: PairQrConnectInput) -> Result<(), IpcError> {
    crate::commands::sandbox::refuse_app(&app, "pairing a device")?;
    // Only a vault transfer takes the password or a confirmation; a sync pairing spends nothing.
    let presence = if qr_session::is_transfer(&app, &input.token) {
        Some(presence_of(
            &app,
            BiometricPurpose::VaultTransfer,
            input.password.as_deref().unwrap_or_default(),
            input.confirmation.as_deref(),
        )?)
    } else {
        None
    };
    qr_session::connect(&app, &input, presence.as_ref()).map_err(IpcError::from)
}

/// The joining device typed the six digits the other one shows. A transfer
/// hands them to the send that is waiting for its code; a sync pairing looks
/// for the device of this vault that shows them (`SYNC_BAD_CODE`,
/// `SYNC_QR_EXPIRED`, `SYNC_QR_UNREACHABLE`).
#[tauri::command]
pub async fn pair_code_connect(
    app: AppHandle,
    purpose: PairQrPurpose,
    code: String,
) -> Result<(), IpcError> {
    crate::commands::sandbox::refuse_app(&app, "pairing a device")?;
    let code = zeroize::Zeroizing::new(code);
    match purpose {
        PairQrPurpose::Transfer => crate::sync::handover::send_code(&app, &code),
        PairQrPurpose::Sync => crate::sync::code_join::join(app.clone(), &code).await,
    }
    .map_err(IpcError::from)
}

ipc_commands!(pair_qr_commands, PAIR_QR_NAMES, commands::pair_qr: [pair_qr_start, pair_qr_cancel, pair_qr_scan, pair_qr_connect, pair_code_connect]);
