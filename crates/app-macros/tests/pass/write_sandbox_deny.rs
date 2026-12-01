#![allow(dead_code)]
use kopek_app_macros::ipc;

include!("../stub/ipc_stub.rs");

#[ipc(write, sandbox = deny)]
fn change(_vault: &mut Session) -> Result<(), ipc::IpcError> {
    Ok(())
}

fn main() {
    assert_eq!(__IPC_META_change.name, "change");
}
