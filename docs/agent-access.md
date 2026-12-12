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
  mix with the owner's work (E8). Closed, except the app's own refreshes in `RELEASES_LOCK_ALLOWED`: `refresh_all`,
  `ensure_fx` (prices) and `import_bybit_history` (the exchange import).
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
| Accounts | 31 | 1 | 30 |
| Automations | 63 | 9 | 54 |
| Contacts | 45 | 0 | 45 |
| Crypto | 50 | 12 | 38 |
| Development | 6 | 6 | 0 |
| DevicesSync | 29 | 29 | 0 |
| Documents | 31 | 4 | 27 |
| Investments | 31 | 9 | 22 |
| Operations | 76 | 8 | 68 |
| Planning | 46 | 2 | 44 |
| Property | 32 | 2 | 30 |
| Reports | 15 | 1 | 14 |
| Security | 19 | 19 | 0 |
| Settings | 24 | 14 | 10 |
| Taxes | 14 | 3 | 11 |
| VaultLifecycle | 32 | 32 | 0 |
| **Total** | 544 | 151 | 393 |

## Closed commands

| Command | Area | Reason |
|---|---|---|
| `allow_merging` | DevicesSync | devices and sync |
| `answer_workflow_wait` | Automations | answers a question addressed to the owner |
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
   `also_reads` never the own or a closed area, the release list at 538 commands, `dev_only` rows closed, and a pinned
   list of commands that must stay closed (exchange keys and targets, workflow variables, themes, data sources,
   questions to the owner, restores from a caller's payload).
