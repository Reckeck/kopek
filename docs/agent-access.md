# Agent access: the command table

An agent (a program connected through `kopek-cli`, spec `vault-cli`) calls the same IPC commands as the window. Before
anything runs, the call is checked against one hand-written table, `crates/app/src/agent_access/table.rs` (E1): every
registered command has exactly one row with its **area**, **access** (`read` or `write`) and **risk flags**, and a closed
row names why it is closed. A command that is not in the table cannot be called.

## Installing kopek-cli

The client ships with the app; its name follows the channel: `kopek-cli` talks to the release app, `kopek-dev-cli` to
the dev app (`crates/kopek-cli/README.md`). `cargo xtask build linux` builds it in the release profile, for the same
target and into the same target directory as the app, and puts it next to the app's binary:

| Package | Where the client is |
|---|---|
| deb, rpm | `/usr/bin/kopek-cli` (`/usr/bin/kopek-dev-cli`), in `PATH` |
| pacman, AUR `kopek-bin` / `kopek-dev-bin` | `/usr/bin/kopek-cli` (`kopek-dev-cli`): the package installs everything in the tarball's `usr/bin` |
| tarball `kopek-<v>-linux-x86_64.tar.gz` | `kopek-<v>-linux-x86_64/usr/bin/kopek-cli`: copy it anywhere in `PATH` |
| AppImage | inside the image only, not in `PATH`: take it from the tarball of the same release, or `./kopek-<v>-x86_64.AppImage --appimage-extract usr/bin/kopek-cli` |
| Flatpak | `/app/bin/kopek-cli` inside the sandbox, on both channels: `flatpak run --command=kopek-cli io.kopek.Kopek status` (`dev.kopek.Kopek` for dev) |
| from source | `cargo install --path crates/kopek-cli` (both binaries) |

Under Flatpak the app's socket lies in `$XDG_RUNTIME_DIR/app/<flatpak id>/`, which the host sees without extra
permissions, so a client on the host (from the tarball or `cargo install`) finds a Flatpak app as well. Inside a
sandbox the app's pid is the sandbox's own, so the socket is numbered by the Flatpak instance id (`flatpak ps`), and the
client checks such a socket by connecting to it instead of by its number; `--instance` takes that id. The key lives in
the client's config directory: on the host `~/.config/kopek-cli/`, under `flatpak run` the app's
`~/.var/app/<flatpak id>/config/kopek-cli/`; a key paired one way is not seen the other way.

Windows and macOS packages do not carry the client yet.

## Areas

Rights are given per area, separately for reading and writing (E5). Contacts and Documents start closed to reading
until the owner switches them on for an agent. Four areas are closed whatever the rights.

| Area | What it covers |
|---|---|
| Operations | operations, categories and categorization rules, operation templates, transfers in transit, distributions, flows and losses, enrichment, cashback bookings |
| Accounts | accounts (stores), envelopes' parent accounts, deposits, loyalty programs, account changes |
| Planning | budgets, the month plan, goals, envelopes, savings, the emergency fund, calculators and scenarios |
| Automations | everything that acts later: automations, workflows, reminders, price alerts |
| Contacts | contacts, debts, shared events, and reads that list contacts (search index, entity card); closed to reading until switched on |
| Documents | documents, templates, attachments, the requisites lookup; closed to reading until switched on |
| Property | property, rent, utilities, meters, vehicles, valuations |
| Taxes | tax settings, boards, exports, taxes paid |
| Investments | portfolio, prices, FX, inflation and key rates, asset classes, data sources |
| Crypto | the crypto module (accounts, operations, positions, tokens) and the exchange import |
| Reports | read-only analytics: reports, dashboard, calendar, net worth |
| Settings | vault and app settings, notifications, themes, pinned items, UI state |
| Security | protection: passwords, PIN, biometrics, autolock, exchange keys. **Always closed.** |
| DevicesSync | devices, pairing, sync, vault handover. **Always closed.** |
| VaultLifecycle | vault files, backups, external copies, sandbox, updates, autostart, the app's lifecycle. **Always closed.** |
| Development | debug-only tools. **Always closed.** |

## Access and flags

- `read` only reads. `write` may change anything: the vault, a file, the app's settings, the OS. A command that writes
  even incidentally is `write` (`list_reminders` refreshes the automatic reminders, `ensure_fx` and `refresh_all` store
  prices, `get_supported_currencies` writes the currency cache, `bybit_balances` reconciles balances).
- `secret`: returns or takes a password, PIN, key or token. Never open.
- `dialog`: opens a native dialog or window or hands something to another program. Never open.
- `network`: talks to an outside address. `network_target_chosen_by_caller`: the address comes from the caller or from
  what the caller saved (data sources, a theme by link, crypto endpoints). Never open.
- `bulk`, `delete`, `runs_later`: the change waits for the owner's «Разрешить» in the app (E7); such an open row is
  always `write`.
- `releases_lock`: the command writes after a network request and releases the vault lock midway, so its change would
  mix with the owner's work (E8). Closed, except the app's own refresh of rates in `RELEASES_LOCK_ALLOWED`: `ensure_fx`
  (`refresh_all` and `import_bybit_history` are closed: they need the network or a live exchange). Under the agent hold the
  owner waits for such a call's network request too.
- `enriches`: the handler starts the background enrichment (`enrich_in_background`). The agent call path must not start
  the background enrichment; its write would land outside the agent's batch. A guard test reads the command sources and
  keeps the flag equal to the handlers that call it.
- `also_writes(&[Area])`: the write also changes records of another area (`crypto_set_override` remembers the
  address in a contact), so the agent needs write rights there too, or the call is refused.
- `also_reads(&[Area])`: the answer carries names or titles from other areas (contacts, documents), so the agent needs
  read rights there too; never the row's own area or a closed one (table below).
- `closed("reason")`: never callable by an agent, whatever its rights.

## Counts

Rows per area (the release build registers 550 commands; the 6 debug-only rows are in Development; Security counts the
12 rows of the owner's own agent settings in `owner_rows.rs`):

| Area | Commands | Closed | Open |
|---|---|---|---|
| Accounts | 31 | 5 | 26 |
| Automations | 63 | 9 | 54 |
| Contacts | 45 | 0 | 45 |
| Crypto | 50 | 14 | 36 |
| Development | 6 | 6 | 0 |
| DevicesSync | 29 | 29 | 0 |
| Documents | 31 | 5 | 26 |
| Investments | 31 | 10 | 21 |
| Operations | 76 | 8 | 68 |
| Planning | 46 | 2 | 44 |
| Property | 32 | 2 | 30 |
| Reports | 15 | 1 | 14 |
| Security | 31 | 31 | 0 |
| Settings | 24 | 14 | 10 |
| Taxes | 14 | 3 | 11 |
| VaultLifecycle | 32 | 32 | 0 |
| **Total** | 556 | 171 | 385 |

## Closed commands

| Command | Area | Reason |
|---|---|---|
| `add_attachment_file` | Documents | writes the sealed file next to the vault, outside every collection a batch copies |
| `allow_merging` | DevicesSync | devices and sync |
| `answer_workflow_wait` | Automations | answers a question addressed to the owner |
| `apply_store_change` | Accounts | saves at once; a put-back would leave a trace for sync |
| `attach_store_to_bank` | Accounts | saves at once; a put-back would leave a trace for sync |
| `autolock_activity` | Security | agent calls never count as activity (C6) |
| `autolock_hold_for_picker` | Security | holds autolock off |
| `biometric_confirm` | Security | confirms the owner's presence |
| `biometric_disable` | Security | changes protection |
| `biometric_enable` | Security | changes protection |
| `biometric_state` | Security | protection |
| `biometric_unlock` | Security | unlocks the vault |
| `book_skipped_run` | Automations | answers a question addressed to the owner |
| `bybit_balances` | Crypto | reconciles balances after a network read (E8) |
| `bybit_executions` | Crypto | sends the device's exchange key and writes its state after the request |
| `calc_scenario_restore` | Planning | takes a record built by the caller; an agent's undo goes through its own batch |
| `change_password` | Security | changes protection |
| `check_interest` | Accounts | answers a question addressed to the owner |
| `clear_exchange_key` | Security | removes an exchange key |
| `close_sandbox` | VaultLifecycle | swaps the open vault |
| `confirm_distribution` | Automations | answers a question addressed to the owner |
| `confirm_estimated_amount` | Automations | answers a question addressed to the owner |
| `confirm_pending_imports` | Crypto | books operations on an exchange the crypto module reads; those are only annotated |
| `confirm_workflow_queued` | Automations | answers a question addressed to the owner |
| `create_bybit_accounts` | Crypto | creates accounts after a network read (E8) |
| `create_vault` | VaultLifecycle | creates a vault file and takes its password |
| `create_vault_backup` | VaultLifecycle | vault files |
| `crypto_network_settings` | Crypto | returns the endpoints and their API keys |
| `crypto_set_network_settings` | Crypto | sets crypto endpoints and keys the caller chooses |
| `crypto_set_tracking_consent` | Crypto | the consent to send addresses to outside services is the owner's |
| `crypto_sync_now` | Crypto | starts a chain read that writes after the network (E8) |
| `crypto_test_network` | Crypto | sends a key to an endpoint the caller chooses |
| `crypto_wipe_module` | Crypto | wipes the whole crypto module |
| `datasource_confirm` | Investments | data sources are closed (E1) |
| `datasource_delete` | Investments | data sources are closed (E1) |
| `datasource_preview` | Investments | fetches an address the caller chooses |
| `datasource_refresh` | Investments | fetches a saved address and writes after it (E8) |
| `datasource_save` | Investments | saves and fetches an address the caller chooses |
| `datasource_test` | Investments | fetches an address the caller chooses |
| `datasources_list` | Investments | source addresses may carry tokens |
| `delete_store` | Accounts | also removes the account's exchange keys, which no batch holds or undoes |
| `delete_vault_file` | VaultLifecycle | deletes a vault file |
| `delete_workflow_var` | Automations | run state of automations; read only through the owner's screens |
| `dev_apply_vault_json` | Development | development only |
| `dev_dump_vault` | Development | development only |
| `dev_export_vault` | Development | development only |
| `dev_open_vault_json_in_editor` | Development | development only |
| `dev_reload_vault_json_from_editor` | Development | development only |
| `dry_run_workflow` | Automations | runs a graph the caller sends; its wire values reach every area and the workflow variables |
| `exchange_key_status` | Crypto | exchange keys are never the agent's (C5), their state included |
| `exit_without_saving` | VaultLifecycle | quits the app |
| `export_report_csv` | Reports | opens a native save dialog |
| `export_selected_csv` | Operations | opens a native save dialog |
| `export_transactions_csv` | Operations | opens a native save dialog |
| `export_transactions_pdf` | Operations | opens a native save dialog |
| `export_transactions_zip` | Operations | opens a native save dialog |
| `export_vault_copy` | VaultLifecycle | exports the vault |
| `flush_vault` | VaultLifecycle | vault lifecycle belongs to the owner |
| `forget_recent_vault` | VaultLifecycle | vault files |
| `get_app_settings` | Settings | returns autolock, sync and device settings |
| `get_autostart` | VaultLifecycle | app lifecycle |
| `import_bybit_history` | Crypto | needs the network or a live exchange; not run by agents in this version |
| `is_sandbox` | VaultLifecycle | vault lifecycle belongs to the owner |
| `link_vault_external` | VaultLifecycle | writes a vault copy outside |
| `list_vault_backups` | VaultLifecycle | vault files |
| `list_workflow_vars` | Automations | run state of automations; read only through the owner's screens |
| `lock_vault_cmd` | VaultLifecycle | locking is the owner's (C6) |
| `mark_notifications_read` | Settings | hides notices of what happened |
| `move_to_back` | VaultLifecycle | app lifecycle |
| `notification_permission` | Settings | may open the OS permission prompt |
| `open_attachment` | Documents | opens a link or a file in an outside program |
| `open_explorer` | Crypto | opens a link in the browser |
| `open_sandbox` | VaultLifecycle | swaps the open vault |
| `pair_code_connect` | DevicesSync | pairing a device |
| `pair_qr_cancel` | DevicesSync | pairing a device |
| `pair_qr_connect` | DevicesSync | pairing a device |
| `pair_qr_scan` | DevicesSync | pairing a device |
| `pair_qr_start` | DevicesSync | pairing a device |
| `pick_vault_file` | VaultLifecycle | opens a native file dialog |
| `preview_bybit_import` | Crypto | sends the device's exchange key and writes its state after the request |
| `raise_to_crypto_level` | Security | changes protection |
| `re_enrich` | Operations | writes after a network lookup (E8) |
| `read_exchange_key_state` | Security | exchange keys are never the agent's (C5), their state included |
| `recent_vaults` | VaultLifecycle | vault files |
| `refresh_all` | Investments | needs the network or a live exchange; not run by agents in this version |
| `refresh_rates` | Investments | writes after a network request (E8) |
| `relocate_recent_vault` | VaultLifecycle | vault files |
| `remove_vault_password` | Security | changes protection |
| `reset_sandbox` | VaultLifecycle | swaps the open vault |
| `resolve_vault_conflict` | VaultLifecycle | takes the vault password |
| `restore_category` | Operations | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_document` | Documents | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_goal` | Planning | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_recent_vault` | VaultLifecycle | vault files |
| `restore_transactions` | Operations | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_vault_backup` | VaultLifecycle | replaces the vault |
| `reveal_vault_folder` | VaultLifecycle | opens the file manager |
| `save_attachment_as` | Documents | opens a native save dialog |
| `save_document_pdf` | Documents | opens a native save dialog |
| `save_personal_tax_file` | Taxes | opens a native save dialog |
| `save_tax_bank_statement` | Taxes | opens a native save dialog |
| `save_tax_file` | Taxes | opens a native save dialog |
| `secure_screen` | Security | changes screen protection |
| `security_state` | Security | protection |
| `send_test_notification` | Settings | shows a system notification |
| `set_autolock` | Security | changes protection |
| `set_autostart` | VaultLifecycle | app lifecycle |
| `set_exchange_key` | Security | takes an exchange key |
| `set_exchange_targets` | Security | returns the exchange key state; changes where future imports book |
| `set_inflation_source` | Investments | data sources are closed (E1) |
| `set_quick_add_shortcut` | Settings | registers a global shortcut in the OS |
| `set_system_bars` | Settings | changes the device window |
| `set_vault_password` | Security | changes protection |
| `set_window_background` | Settings | changes the window |
| `set_workflow_var` | Automations | run state of automations; read only through the owner's screens |
| `sync_confirm_pairing` | DevicesSync | pairing a device |
| `sync_decide_plan` | DevicesSync | devices and sync |
| `sync_dismiss_offer` | DevicesSync | devices and sync |
| `sync_forget_peer` | DevicesSync | devices and sync |
| `sync_history` | DevicesSync | devices and sync |
| `sync_journal` | DevicesSync | devices and sync |
| `sync_open_firewall` | DevicesSync | changes the OS firewall |
| `sync_open_notification_settings` | DevicesSync | opens OS settings |
| `sync_pair` | DevicesSync | pairing a device |
| `sync_peers` | DevicesSync | devices and sync |
| `sync_restore_backup` | DevicesSync | devices and sync |
| `sync_resume_peer` | DevicesSync | devices and sync |
| `sync_set_settings` | DevicesSync | devices and sync |
| `sync_status` | DevicesSync | devices and sync |
| `sync_undo` | DevicesSync | devices and sync |
| `theme_delete` | Settings | a theme styles every screen, the owner's approval dialog too |
| `theme_export_file` | Settings | opens a native save dialog |
| `theme_fetch_url` | Settings | fetches an address the caller chooses |
| `theme_import_file` | Settings | opens a native file dialog |
| `theme_save` | Settings | a theme styles every screen, the owner's approval dialog too |
| `transfer_browse_start` | DevicesSync | hands the vault over to a device |
| `transfer_browse_stop` | DevicesSync | hands the vault over to a device |
| `transfer_receive_decide` | DevicesSync | hands the vault over to a device |
| `transfer_receive_start` | DevicesSync | hands the vault over to a device |
| `transfer_receive_stop` | DevicesSync | hands the vault over to a device |
| `transfer_send` | DevicesSync | hands the vault over to a device |
| `transfer_send_cancel` | DevicesSync | hands the vault over to a device |
| `transfer_send_code` | DevicesSync | hands the vault over to a device |
| `undo_cashback_booking` | Operations | takes a record built by the caller; an agent's undo goes through its own batch |
| `undo_rent_move` | Property | takes a record built by the caller; an agent's undo goes through its own batch |
| `undo_store_change` | Accounts | saves at once; a put-back would leave a trace for sync |
| `unlink_vault_external` | VaultLifecycle | vault files |
| `unlock_vault` | VaultLifecycle | takes the vault password |
| `update_app_settings` | Settings | also changes sync, the device name and the online lookup consent |
| `update_check_now` | VaultLifecycle | app lifecycle |
| `update_restart_now` | VaultLifecycle | restarts the app |
| `update_settings` | Settings | also switches notifications, modules and the level the owner sees; a narrower command later |
| `update_status` | VaultLifecycle | app lifecycle |
| `validate_password_strength` | Security | takes a password |
| `vault_file_encrypted` | VaultLifecycle | vault files |
| `vault_link_status` | VaultLifecycle | vault files |
| `vault_schema` | Development | development only |
| `vault_status` | VaultLifecycle | vault lifecycle belongs to the owner |
| `vehicle_restore_car` | Property | takes a record built by the caller; an agent's undo goes through its own batch |

## Reads that need more than their own area

`also_reads`: the answer carries contact names or document titles from another area, so the agent needs read rights there too (E5), or the call is refused.

| Command | Area | Also needs read rights in |
|---|---|---|
| `crypto_list_operations` | Crypto | Contacts |
| `crypto_operation_detail` | Crypto | Contacts |
| `crypto_relations` | Crypto | Contacts |
| `get_budget_overview` | Planning | Contacts |
| `get_calendar` | Reports | Contacts |
| `get_dashboard_today` | Reports | Contacts |
| `get_month_flow` | Reports | Contacts |
| `get_report` | Reports | Contacts |
| `get_store_links` | Accounts | Contacts, Documents |
| `get_tax_export` | Taxes | Contacts, Documents |
| `get_upcoming` | Planning | Contacts |
| `list_notifications` | Settings | Contacts |
| `list_reminders` | Automations | Contacts |
| `search_transactions` | Operations | Contacts |

## The agent batch

Every agent write runs as one batch (E6, `crates/app/src/agent_access/batch.rs`, the history in
`crates/usecases/src/usecases/agent/`):

1. One agent write at a time, whichever agent asks.
2. The batch takes the **agent hold** on the vault (`crates/app/src/vault_mutex.rs`). From then on only the command the
   batch runs reaches the vault; the owner's commands, the scheduler, sync and the writer wait until the hold ends.
3. Under the hold: a copy of the collections the row declares (`touches`), then the command runs through the window's
   own entry with the batch id in the invoke header `x-kopek-agent-batch`, then the diff, all under that one hold.
4. The diff becomes one history entry: the counts (added, changed, removed), each record marked «changed by agent X».
   A change outside the row's `touches` is put back and the call fails (`INVALID_INPUT`, journaled as `refused`); a
   failed command's partial change is put back (journaled as `rolled_back`).
5. The window is told with `agent-changed` (`command`, `area`, `changed` = all records touched, and `added`,
   `updated`, `removed`).

**The lock window is closed.** The copy, the command's own write and the diff happen under one hold, so an owner's or
the scheduler's write to the same collections can no longer land between them, be attributed to the agent or be
reverted by its undo. How the command gets through its own batch's hold: the command's `State<'_, AppState>`
(`crate::commands::State`, Tauri's state plus a claim) reads the header and claims the hold for the async task (or the
thread of a sync command) it runs on, until the command returns; `#[ipc]` commands take that `State` in their entry and
`ipc::run` carries the claim into its `spawn_blocking` step. Anyone else, including a task the command spawns, waits.
The guard test `every_open_write_row_runs_inside_the_agent_hold` reads every open write row's handler and fails when it
takes no `State<'_, AppState>` (and is not `#[ipc]`) or its body has `spawn`, `.state::<`, `try_state`,
`run_on_main_thread`, `block_on` or `flush_now`; such a row is closed with "writes outside the agent batch path"
(none today: all open write rows pass). Limits: the scan reads the handler's own body, not the helpers it calls; a
helper that waits on another task or thread that needs the vault would stall until the call's time-out (60 s), after
which the batch ends and that late write is not the agent's. The owner waits for the length of one agent command
(network included for `ensure_fx`).

**Saves wait for the writer.** A put-back (the rollback of a failed command, a change over 20 records, an allowed change
that came out different) is clean only because the command's save only marks the vault dirty and the write-behind writer
waits for the agent hold. A command that saves at once (`transact_now`, `persist_now`, `flush_pending`, `write_now`,
`Commit::WriteNow`, `prepare_flush`, a direct `VaultFile::`, `fs::write` or `File::create`) would already have put the
change and its sync stamps or tombstones in the file. The guard test `no_open_write_row_saves_at_once` reads every open
write row's handler and follows the functions it calls (in `crates/app` and `crates/usecases`, by name) up to three calls
deep, without following the commit plumbing (`transact`, `persist`, `apply_commit`, `run`: write-behind in the app) or
`drop`; a row that reaches one of those words is closed with "saves at once; a put-back would leave a trace for sync"
(`attach_store_to_bank`: its `replace_doc` flushes and writes a `.bak` first). Limits: calls are matched by name, so a name
defined many times is followed into every body, and a handler's call to the usecase of its own name is followed too; deeper than three calls common names (`new`, `default`) lead to unrelated
cache files, so the scan stops there; macros, closures passed elsewhere and trait objects are not followed. Behind it the
batch checks at run time too: it takes `Session::save_mark` when the hold starts, and when `Session::saved_since` says a
newer revision reached the disk during the hold, it does not put the change back; it keeps it as applied (a history entry
the owner can undo) and the call fails with `INVALID_INPUT` ("saved at once"). A change outside the row is still put
back.

**Touches are proven, not promised.** An open write row flagged `delete` or `bulk` keeps its `touches` only when a test
runs it through the batch with invented data and `assert_touches` checks the diff against the row; a row without
such a test is closed with "touches not verified yet" (none today). Verified: `archive_category`,
`archive_store`, `delete_contact`, `create_contact`, `create_store`, and in `crates/app/src/agent_access/batch_tests/` (a
file per area, records invented in `fixtures.rs`): `add_transaction`, `update_transaction`, `delete_transaction`,
`delete_transactions`, `set_transaction_categories`, `set_transaction_dates`, `move_transactions`, `delete_category` (it
re-keys rules, limits and utility items too, so its row names `Budgets` and `UtilityItems` beyond the operations),
`delete_categorization_rule`, `delete_operation_template`, `delete_budget` (its notices go with it: `NotificationLog`),
`delete_envelope`, `delete_reminder`, `delete_price_alert`, `delete_goal` (its envelopes; its goal-paused reaction
switches off the workflows that only save into it, so the row names `Workflows`), `calc_scenario_delete` (the goals
built from it forget it), `delete_automation` and `delete_workflow` (the workflow with its runs, queue, questions,
variables and state), `discard_workflow_draft`, `delete_workflow_test`, `run_automation` and `run_workflow_now` (what a
run reaches: operations with their distribution and property link, planned items, reminders, the workflow records and
the notices), `run_workflow_as_of` and `catch_up_workflow` (the same, plus the schedule's time zone they fix in
`settings` the first time), `undo_backdated_runs`, the shared events (`delete_shared_purchase` and
`delete_shared_settlement` take their payment with its property link; `delete_shared_event`, `delete_shared_item`,
`remove_shared_participant` change only the event), `delete_document`, `remove_attachment` (marks it removed),
`property_valuation_delete`, `delete_meter_reading`, `delete_utility_item` (its readings go with it), `backdate_utility`
(readings and payments) and `undo_utility_backdate` (the bulk delete of its payments plus the readings), `move_rent`
(the rooms and the automation it carries over), `relink_rent_payments` (the payments only), `undo_distribution` (its
transfers and envelope moves) and `drop_distribution_part` (the income's parts and the planned item),
`retry_automation_run` (a run's reach), `discard_workflow_queued` (the batch and its refused run, now skipped), and in
the crypto area `crypto_forget_account` (the account, its positions, its wallets archived; its operations stay),
`crypto_set_override` (the correction, the fiat operation it joins to a chain and the contact that learns the address),
`discard_pending_imports` (staged fills dropped and remembered, nothing booked) and `crypto_archive_manual_wallets` (the
hand-kept wallets flagged archived at level 3, and the emergency fund that leaves them). `confirm_pending_imports` stays
closed: it books operations on an exchange the crypto module reads, and such accounts are only annotated.
`apply_store_change` and `undo_store_change` stay closed: their `replace_doc` flushes and writes a `.bak`, like
`attach_store_to_bank`. `add_attachment_file` is closed: it writes the sealed file next to the vault, which no batch
copies or puts back. `refresh_all`
and `import_bybit_history` stay closed: they need the network or a live exchange. A command whose handler takes the Wry `AppHandle` cannot run on the mock
runtime: its test runs the handler's vault step inside the batch, claiming the hold as the handler's `State` would
(`add_transaction`, `update_transaction`). `delete_store` stays closed: it also drops the account's exchange keys,
which live outside every collection a batch copies.

**Undo.** The owner undoes an agent's applied change as a whole: each record goes back to its value before unless it
changed since (then it is left and named, the rule of `sync_undo`). The undo is the owner's change and is journaled.
The owner's command is `undo_agent_change(change_id)` («Отменить» on a journal line; a closed `Security` row). The
journal gives a line its `change_id` only while it can be undone: an agent's applied change not undone yet; a revoked
agent's change stays undoable. The command answers `{ restored, left }` or refuses with `AGENT_UNDO_GONE` (not in the
history: unknown or older than the history keeps), `AGENT_UNDO_NOT_UNDOABLE` (rolled back, refused, or the owner's own
undo), `AGENT_UNDO_ALREADY`, or `AGENT_UNDO_CHANGED_SINCE` (every record changed since: nothing is put back and the
change is not marked undone). Afterwards it emits `agent-changed` so the screens re-read. The window confirms first
(`ConfirmDialog`) only for a change that removed records or touched more than one; a one-record change is undone at
once with a toast. The line then reads «отменено».

**History and journal.** `VaultDoc::agent_changes` is this device's own (not synced). It keeps the newest 200 entries
of the last 30 days, whichever keeps fewer (`MAX_AGENT_CHANGES`, `AGENT_CHANGE_DAYS`). The journal (E11) lists, newest
first: the change id, the agent, the command, its area, the counts, the result (`applied`, `rolled_back`, `refused`) and
whether it was undone; no names, amounts or record values.

**Reads and refused calls in the journal (E11, owner 2026-12-13).** Every read an agent makes, and every call of a known
row refused by the table, the rights or the owner (`AGENT_FORBIDDEN`, `AGENT_CLOSED`, `AGENT_REFUSED` for a «Нет», no answer or a hang-up, `AGENT_CHANGED_SINCE`; reads and writes alike), is a line in
`VaultDoc::agent_calls` (`AgentCallLine`, local, never synced): `kind` (`read` or `refused`), the agent's id, the command,
its area and the row's `also_reads` areas (debug names, from the table), the result code (`ok` or the error code), the
first and last time and a `count`. Never the arguments, a value or a count of what was returned; not undoable, no «made
by agent» mark. Calls of one agent to one command with the same kind and code within 60 s of a line's first call fold
into it (`AGENT_CALL_FOLD_SECS`): the count goes up and `last_at` moves. The lines are bounded **apart from the
changes**: the newest 500 (`MAX_AGENT_CALLS`) whose last call is within 30 days. A separate bound, because one polling
agent would otherwise push the undoable changes out of their 200 within minutes. Not journaled: an unknown name or
`plugin:*` (no row, so nothing of the agent's own text is stored), `AGENT_BUSY`, and any call while the vault is locked
(`REQUIRES_UNLOCK`) or another vault is open (`AGENT_VAULT_CHANGED`): there is no vault to write the line into, and the
gate refuses those calls anyway. A line is added after the call answered, under a short plain hold of the vault;
it marks the vault dirty **without waking the writer** (`Session::persist_later`), so reads cost no disk write of their
own: the lines go to disk with the next save, a flush (lock, close, the window hidden) or the close. A crash before that
loses them. The owner's journal (`get_agent_journal`) merges both lists, newest first by a line's last call.

**Lock, close and swap.** The gate's `shut()` refuses new calls and waits for the call in flight, so a batch never
finds another vault at its diff (`through_the_gate_a_batch_never_sees_another_vault`). When the flush of a lock fails
the vault stays open but agents stay out: the gate opens again only on the next successful open or unlock.

**Asking the owner (E7).** A write whose row is `delete`, `bulk` or `runs_later`, or by an agent with «Спрашивать
каждое изменение», first runs as a **preview**: under the agent hold the open session is swapped for its sandbox copy
(`Session::sandbox`: never writes the file, stamps nothing for sync, no save hook), the command runs on it, the change is
read off it and the real session goes back untouched; no history entry. Any other write runs at once; when its change
is over `ASK_ABOVE_RECORDS` (20) records it is put back under the same hold with no history entry (`take_back`) and
that change becomes the question. The question is `agent-approval-requested` (`AgentApprovalRequest`: request id,
agent, command, area, reason, counts, up to 100 records as collection, id, kind and a name taken from `name`, `title`
or `label`; never a value or an amount), kept in memory in `AgentApprovals`, one per agent (a second gets
`AGENT_BUSY`). The vault is neither held nor gated while it waits, so the app stays usable. The owner answers with
`answer_agent_approval` (`list_agent_approvals` lists what waits). Allowed: the rights are checked again and the
command runs again through the batch; when its change differs from the preview (changed and removed records by key and
kind, added records counted per collection, since a new record gets a new id) it is put back and the agent gets
`AGENT_CHANGED_SINCE`. Refused, two minutes without an answer, a lock, close or swap (the gate's `shut` drops every
waiting request), or the agent's connection closing while it waits (looked at every 250 ms; a later «Разрешить» finds
nothing) answer `AGENT_REFUSED` and nothing stays. Whenever a request ends the window gets `agent-approval-closed`
(`id`, `outcome`: `allowed`, `refused`, `timeout`, `locked`, `disconnected` or `changed_since`; an allowed one after its
run), so the dialog closes itself. A preview that changes nothing runs again without a
question, held to the same check. **The agent's call stays open while it waits** (no polling frame): a client waits
at least 130 s for a write's answer; the 60 s call time-out covers each run of the command, not the wait.

**Codes an agent gets.** `UNKNOWN_COMMAND`, `AGENT_CLOSED` (closed row or `plugin:*`), `AGENT_FORBIDDEN` (no right),
`AGENT_UNKNOWN` (not paired), `REQUIRES_UNLOCK` (locked), `AGENT_VAULT_CHANGED` (the connection's vault was closed;
connect again), `AGENT_BUSY` (the connection's previous call still runs, or the agent already has a change waiting for the owner),
`AGENT_REFUSED` (the owner refused, did not answer in two minutes, the vault was locked, or the agent disconnected), `AGENT_CHANGED_SINCE`
(the allowed change came out different; put back), `AGENT_TIMEOUT`, `BAD_ARGS`,
`INVALID_INPUT` (among others: a change outside the row, put back; a change saved at once, kept for the owner's undo), the command's own codes, and `UNKNOWN`.

## Adding or changing a command

1. Register the command as usual (skill `ipc-command`). `cargo test -p trade-app agent_access` now fails and names it.
2. Read the command's code, not its name, and add one row to `table.rs` in name order:
   `read("name", Area)` or `write("name", Area)`, then the flags (`.secret()`, `.dialog()`, `.network()`,
   `.network_target_chosen_by_caller()`, `.bulk()`, `.delete()`, `.runs_later()`, `.releases_lock()`, `.enriches()`, `.also_reads(&[Area])`), `.dev_only()` for a
   command registered under `#[cfg(debug_assertions)]`, and `.closed("reason")` when no agent may call it.
3. When in doubt, close it with a reason; opening a command later is a deliberate change of this table.
4. Run the test again. It checks: one row per registered command (release and debug lists), rows sorted, closed rows
   with a reason, no open `secret`, `dialog` or caller-chosen address, no open command in a closed area, open
   `delete`/`bulk`/`runs_later` rows are `write`, `releases_lock` only in the allow list, `enriches` equal to the handlers that call `enrich_in_background`,
   `also_reads` never the own or a closed area, every open write row inside the agent hold and none saving at once (above), the release list at 550 commands, `dev_only` rows closed, and a pinned
   list of commands that must stay closed (exchange keys and targets, workflow variables, themes, data sources,
   questions to the owner, restores from a caller's payload).
