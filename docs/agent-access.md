# Agent access: the command table

An agent (a program connected through `kopek-cli`, spec `vault-cli`) calls the same IPC commands as the window. Before
anything runs, the call is checked against one hand-written table, `crates/app/src/agent_access/table.rs` (E1): every
registered command has exactly one row with its **area**, **access** (`read` or `write`) and **risk flags**, and a closed
row names why it is closed. A command that is not in the table cannot be called.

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
  (`refresh_all` and `import_bybit_history` are closed until their touches are verified). Under the agent hold the
  owner waits for such a call's network request too.
- `enriches`: the handler starts the background enrichment (`enrich_in_background`). The agent call path must not start
  the background enrichment; its write would land outside the agent's batch. A guard test reads the command sources and
  keeps the flag equal to the handlers that call it.
- `also_reads(&[Area])`: the answer carries names or titles from other areas (contacts, documents), so the agent needs
  read rights there too; never the row's own area or a closed one (table below).
- `closed("reason")`: never callable by an agent, whatever its rights.

## Counts

Rows per area (the release build registers 538 commands; the 6 debug-only rows are in Development):

| Area | Commands | Closed | Open |
|---|---|---|---|
| Accounts | 31 | 4 | 27 |
| Automations | 63 | 20 | 43 |
| Contacts | 45 | 5 | 40 |
| Crypto | 50 | 18 | 32 |
| Development | 6 | 6 | 0 |
| DevicesSync | 29 | 29 | 0 |
| Documents | 31 | 6 | 25 |
| Investments | 31 | 10 | 21 |
| Operations | 76 | 10 | 66 |
| Planning | 46 | 4 | 42 |
| Property | 32 | 9 | 23 |
| Reports | 15 | 1 | 14 |
| Security | 19 | 19 | 0 |
| Settings | 24 | 14 | 10 |
| Taxes | 14 | 3 | 11 |
| VaultLifecycle | 32 | 32 | 0 |
| **Total** | 544 | 190 | 354 |

## Closed commands

| Command | Area | Reason |
|---|---|---|
| `allow_merging` | DevicesSync | devices and sync |
| `answer_workflow_wait` | Automations | answers a question addressed to the owner |
| `apply_store_change` | Accounts | touches not verified yet |
| `autolock_activity` | Security | agent calls never count as activity (C6) |
| `autolock_hold_for_picker` | Security | holds autolock off |
| `backdate_utility` | Property | touches not verified yet |
| `biometric_confirm` | Security | confirms the owner's presence |
| `biometric_disable` | Security | changes protection |
| `biometric_enable` | Security | changes protection |
| `biometric_state` | Security | protection |
| `biometric_unlock` | Security | unlocks the vault |
| `book_skipped_run` | Automations | answers a question addressed to the owner |
| `bybit_balances` | Crypto | reconciles balances after a network read (E8) |
| `bybit_executions` | Crypto | sends the device's exchange key and writes its state after the request |
| `calc_scenario_delete` | Planning | touches not verified yet |
| `calc_scenario_restore` | Planning | takes a record built by the caller; an agent's undo goes through its own batch |
| `catch_up_workflow` | Automations | touches not verified yet |
| `change_password` | Security | changes protection |
| `check_interest` | Accounts | answers a question addressed to the owner |
| `clear_exchange_key` | Security | removes an exchange key |
| `close_sandbox` | VaultLifecycle | swaps the open vault |
| `confirm_distribution` | Automations | answers a question addressed to the owner |
| `confirm_estimated_amount` | Automations | answers a question addressed to the owner |
| `confirm_pending_imports` | Crypto | touches not verified yet |
| `confirm_workflow_queued` | Automations | answers a question addressed to the owner |
| `create_bybit_accounts` | Crypto | creates accounts after a network read (E8) |
| `create_vault` | VaultLifecycle | creates a vault file and takes its password |
| `create_vault_backup` | VaultLifecycle | vault files |
| `crypto_archive_manual_wallets` | Crypto | touches not verified yet |
| `crypto_forget_account` | Crypto | touches not verified yet |
| `crypto_network_settings` | Crypto | returns the endpoints and their API keys |
| `crypto_set_network_settings` | Crypto | sets crypto endpoints and keys the caller chooses |
| `crypto_set_override` | Crypto | touches not verified yet |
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
| `delete_automation` | Automations | touches not verified yet |
| `delete_document` | Documents | touches not verified yet |
| `delete_goal` | Planning | touches not verified yet |
| `delete_meter_reading` | Property | touches not verified yet |
| `delete_shared_event` | Contacts | touches not verified yet |
| `delete_shared_item` | Contacts | touches not verified yet |
| `delete_shared_purchase` | Contacts | touches not verified yet |
| `delete_shared_settlement` | Contacts | touches not verified yet |
| `delete_store` | Accounts | also removes the account's exchange keys, which no batch holds or undoes |
| `delete_utility_item` | Property | touches not verified yet |
| `delete_vault_file` | VaultLifecycle | deletes a vault file |
| `delete_workflow` | Automations | touches not verified yet |
| `delete_workflow_test` | Automations | touches not verified yet |
| `delete_workflow_var` | Automations | run state of automations; read only through the owner's screens |
| `dev_apply_vault_json` | Development | development only |
| `dev_dump_vault` | Development | development only |
| `dev_export_vault` | Development | development only |
| `dev_open_vault_json_in_editor` | Development | development only |
| `dev_reload_vault_json_from_editor` | Development | development only |
| `discard_pending_imports` | Crypto | touches not verified yet |
| `discard_workflow_draft` | Automations | touches not verified yet |
| `discard_workflow_queued` | Automations | touches not verified yet |
| `drop_distribution_part` | Operations | touches not verified yet |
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
| `import_bybit_history` | Crypto | touches not verified yet |
| `is_sandbox` | VaultLifecycle | vault lifecycle belongs to the owner |
| `link_vault_external` | VaultLifecycle | writes a vault copy outside |
| `list_vault_backups` | VaultLifecycle | vault files |
| `list_workflow_vars` | Automations | run state of automations; read only through the owner's screens |
| `lock_vault_cmd` | VaultLifecycle | locking is the owner's (C6) |
| `mark_notifications_read` | Settings | hides notices of what happened |
| `move_rent` | Property | touches not verified yet |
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
| `property_valuation_delete` | Property | touches not verified yet |
| `raise_to_crypto_level` | Security | changes protection |
| `re_enrich` | Operations | writes after a network lookup (E8) |
| `read_exchange_key_state` | Security | exchange keys are never the agent's (C5), their state included |
| `recent_vaults` | VaultLifecycle | vault files |
| `refresh_all` | Investments | touches not verified yet |
| `refresh_rates` | Investments | writes after a network request (E8) |
| `relink_rent_payments` | Property | touches not verified yet |
| `relocate_recent_vault` | VaultLifecycle | vault files |
| `remove_attachment` | Documents | touches not verified yet |
| `remove_shared_participant` | Contacts | touches not verified yet |
| `remove_vault_password` | Security | changes protection |
| `reset_sandbox` | VaultLifecycle | swaps the open vault |
| `resolve_vault_conflict` | VaultLifecycle | takes the vault password |
| `restore_category` | Operations | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_document` | Documents | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_goal` | Planning | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_recent_vault` | VaultLifecycle | vault files |
| `restore_transactions` | Operations | takes a record built by the caller; an agent's undo goes through its own batch |
| `restore_vault_backup` | VaultLifecycle | replaces the vault |
| `retry_automation_run` | Automations | touches not verified yet |
| `reveal_vault_folder` | VaultLifecycle | opens the file manager |
| `run_automation` | Automations | touches not verified yet |
| `run_workflow_as_of` | Automations | touches not verified yet |
| `run_workflow_now` | Automations | touches not verified yet |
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
| `undo_backdated_runs` | Automations | touches not verified yet |
| `undo_cashback_booking` | Operations | takes a record built by the caller; an agent's undo goes through its own batch |
| `undo_distribution` | Operations | touches not verified yet |
| `undo_rent_move` | Property | takes a record built by the caller; an agent's undo goes through its own batch |
| `undo_store_change` | Accounts | touches not verified yet |
| `undo_utility_backdate` | Property | touches not verified yet |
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

**Touches are proven, not promised.** An open write row flagged `delete` or `bulk` keeps its `touches` only when a test
runs it through the batch with invented data and `assert_touches` checks the diff against the row; the others are
closed with "touches not verified yet" (38 rows today, among them the crypto overrides, the utility backdating,
the store changes and the workflow runs). Verified: `archive_category`, `archive_store`, `delete_contact`,
`create_contact`, `create_store`, and in `crates/app/src/agent_access/batch_tests/` (a file per area, records invented
in `fixtures.rs`): `add_transaction`, `update_transaction`, `delete_transaction`, `delete_transactions`,
`set_transaction_categories`, `set_transaction_dates`, `move_transactions`, `delete_category` (it re-keys rules, limits
and utility items too, so its row names `Budgets` and `UtilityItems` beyond the operations), `delete_categorization_rule`,
`delete_operation_template`, `delete_budget` (its notices go with it: `NotificationLog`), `delete_envelope`,
`delete_reminder`, `delete_price_alert`. A command whose handler takes the Wry `AppHandle` cannot run on the mock
runtime: its test runs the handler's vault step inside the batch, claiming the hold as the handler's `State` would
(`add_transaction`, `update_transaction`). `delete_store` stays closed: it also drops the account's exchange keys,
which live outside every collection a batch copies.

**Undo.** The owner undoes an agent's applied change as a whole: each record goes back to its value before unless it
changed since (then it is left and named, the rule of `sync_undo`). The undo is the owner's change and is journaled.

**History and journal.** `VaultDoc::agent_changes` is this device's own (not synced). It keeps the newest 200 entries
of the last 30 days, whichever keeps fewer (`MAX_AGENT_CHANGES`, `AGENT_CHANGE_DAYS`). The journal (E11) lists, newest
first: the change id, the agent, the command, its area, the counts, the result (`applied`, `rolled_back`, `refused`) and
whether it was undone; no names, amounts or record values.

**Lock, close and swap.** The gate's `shut()` refuses new calls and waits for the call in flight, so a batch never
finds another vault at its diff (`through_the_gate_a_batch_never_sees_another_vault`). When the flush of a lock fails
the vault stays open but agents stay out: the gate opens again only on the next successful open or unlock.

**Codes an agent gets.** `UNKNOWN_COMMAND`, `AGENT_CLOSED` (closed row or `plugin:*`), `AGENT_FORBIDDEN` (no right),
`AGENT_UNKNOWN` (not paired), `REQUIRES_UNLOCK` (locked), `AGENT_VAULT_CHANGED` (the connection's vault was closed;
connect again), `AGENT_BUSY` (the connection's previous call still runs), `AGENT_TIMEOUT`, `BAD_ARGS`,
`INVALID_INPUT` (among others: a change outside the row, put back), the command's own codes, and `UNKNOWN`.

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
   `also_reads` never the own or a closed area, every open write row inside the agent hold (above), the release list at 538 commands, `dev_only` rows closed, and a pinned
   list of commands that must stay closed (exchange keys and targets, workflow variables, themes, data sources,
   questions to the owner, restores from a caller's payload).
