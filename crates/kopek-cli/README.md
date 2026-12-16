# kopek-cli

The command-line client an AI agent (or a script) runs to call the **open** Kopek app as a paired agent (spec
`vault-cli`, E10). It talks to the app over a local Unix socket, proves itself with an Ed25519 key the owner paired in
the app, and prints JSON. It holds no Kopek code: the wire, the socket places and the signed message are written down
here and checked against test vectors shared with the app (`crates/app/src/agent_socket`).

Two binaries: `kopek-cli` talks to the release app (`io.kopek.*`), `kopek-dev-cli` to the dev app (`dev.kopek.*`).

## Install

The Linux packages ship the client next to the app (`/usr/bin/kopek-cli`, dev `kopek-dev-cli`; Flatpak
`flatpak run --command=kopek-cli io.kopek.Kopek …`): `docs/agent-access.md`, "Installing kopek-cli". From source:

```bash
cargo install --path crates/kopek-cli            # both binaries into ~/.cargo/bin
```

Linux and macOS. The app must run with a vault unlocked and Settings › Security › Agents switched on.

## Pair

In the app open Settings › Security › Agents › «Подключить агента», then within two minutes:

```bash
kopek-cli pair --name claude
# stderr:  Код: 481920
#          Подтвердите код в Kopek: Настройки › Безопасность › Агенты
# stdout:  { "paired": true, "name": "claude", "agent": "agent-7f3c…", "code": "481920" }
```

Messages for the owner are Russian; `--lang en` or an English `LANG` switches them to English. The command waits until
the owner confirms the code or the pairing window closes. The new agent has no rights: the owner switches areas on in
the app.

The key is `$XDG_CONFIG_HOME/kopek-cli/agents/<name>.key` (else `~/.config/…`): the directory 0700, the file 0600. A key
file others can read is refused (`KEY_MODE`). With one key `--name` may be left out.

## Calls

```bash
kopek-cli status                                    # paired? app found? vault open? areas it may read/write
kopek-cli commands                                  # the commands this agent may call now
kopek-cli describe list_contacts                    # area, read/write, flags, whether the owner is asked
kopek-cli call list_contacts
kopek-cli call create_contact --args '{"input":{"name":"Corner Bakery","kind":"company","note":"","accounts":[]}}'
echo '{"id":"c-1"}' | kopek-cli call delete_contact --args-file -
kopek-cli call list_contacts --instance 41237       # when several Kopek instances run
kopek-cli unpair                                    # deletes the local key
```

Arguments are a JSON object: `--args`, `--args-file <path>` (`-` is stdin), or none (`{}`). The result goes to stdout as
JSON; an error goes to stderr as `{"code": "...", "message": "..."}`.

A deletion, a bulk change, anything that runs later, a change of more than 20 records, or any change of an agent set to
«Спрашивать каждое изменение» waits for the owner's «Разрешить» in the app, up to two minutes. The client waits
150 s by default (`--timeout <seconds>`).

`unpair` deletes only the local key; the owner revokes the agent in the app.

## MCP: an assistant without a shell

`kopek-cli mcp` serves the commands below as tools of the Model Context Protocol over stdio. The assistant starts the
program itself; pair the agent once in a terminal first (above).

```bash
claude mcp add kopek -- kopek-cli mcp                # Claude Code; with several keys: kopek-cli --name claude mcp
```

```json
{ "mcpServers": { "kopek": { "command": "kopek-cli", "args": ["mcp"] } } }
```

Under Flatpak the command is `flatpak` with `run --command=kopek-cli io.kopek.Kopek mcp`.

- The tools: `status`, `month`, `accounts`, `operations`, `categories`, `budget`, `regular`, `products`,
  `add_operation`, `categorize`, and for everything else `commands` (filtered by `area`, `search`) and `call`.
- The server has no rights of its own. Each tool call is a call of the paired agent: the app checks its rights, asks the
  owner, writes the journal. The app may lock, close and open again while the server runs.
- An error of the app is the tool's answer with `isError` and the same `{"code", "message"}`.
- Up to three calls run at once. A cancelled call, or the end of the input, closes its connection, and the app takes
  back a question the owner has not answered. A change cancelled later than that may have been saved.
- Protocol versions: `2026-07-28` (no handshake, `server/discover`) and, through `initialize`, `2025-11-25`,
  `2025-06-18`, `2025-03-26`, `2024-11-05`.

## Everyday commands

On top of `call`, the client has commands an agent uses without knowing the 388 command names (spec `vault-cli-use`).
Each opens one connection and uses it for every read and write it needs. Names replace ids: an account, a category or a
product is given by id or name, ignoring case and ё/е; an exact match wins over a partial one. Two matches are
`AMBIGUOUS` with `candidates` (ids and names); none is `NOT_FOUND` with the nearest names. **A write takes an id or the
full name, never a partial one.**

```bash
kopek-cli accounts                                    # balances as the app gives them + its net worth; --archived shows archived ones
kopek-cli categories                                  # key, name, Russian name of a built-in one, group
kopek-cli operations --month 2026-12 --category Groceries --limit 20 --offset 0
kopek-cli operations --account 'Main bank' --from 2026-12-01 --to 2026-12-15 --search coffee --kind expense
kopek-cli operations --month 2026-12 --by-period      # the month by the operation's period, as `month` counts it
kopek-cli budget --month 2026-12                      # limits (running month only) and the month plan
kopek-cli regular --days 30                           # automations and what falls due
kopek-cli products                                    # the directory
kopek-cli products 'Milk 1l' --limit 12               # one product with its price history
kopek-cli month 2026-12 --top 12                      # one answer to analyse a month (below)
kopek-cli add expense --account 'Main bank' --amount 12.50 --currency USD --category Groceries --note milk --item 'Milk 1l=5.00 for 2' --dry
kopek-cli add income --account Cash --amount 1500 --currency USD --category Salary
kopek-cli add transfer --from Cash --to 'Main bank' --amount 100 --currency USD
kopek-cli categorize <operation-id> Groceries --dry
kopek-cli skill                                       # the SKILL.md for an agent, shipped inside the binary
```

Amounts and dates are the strings the app gives (no floating point), every amount with its currency. A list carries
`total`, `shown`, `more` and `next_offset`; 20 rows by default, 100 at most. Currency codes are upper case everywhere.
**Days are local days in the app's zone**: the app tells it in its welcome frame (`zone`, the one its settings use for
days and months) and every answer prints it as `time_zone` (`{"name", "source": "app"}`). An older app that does not
tell falls back to this computer's zone, and the answer says so (`source: "os"` with a `note`). The rules of every IANA
zone are compiled in (`chrono-tz`, as in the app). The client adds, subtracts and compares no amount: every
figure comes from an app command.

**`operations`** (`list_transactions_page`): each row has `kind` as the app stores it (`payment`, `topup`, `transfer`,
`convert`), its own `money` in its own currency, the account names and the categories it carries. A transfer carries
none; nothing is relabelled. An operation shows every account it touches: both of a transfer, every account an income was
received on (`received_in_parts`), both sides of an exchange; a transfer template in `regular` shows both too. A purchase
line has `line_total` (the total of the whole line) and its `currency` (the receipt's when there is one). The card
purchases of the crypto module stand among the rows in their places (`kind: card_purchase`: the shop's price in `money`,
`counted_in_budget` negative for a refund); without the Crypto right they are named under `missing`. `--month`, `--from` and `--to` select by the money date; **`--by-period`** selects by the
operation's period (`TxFilter.period`), which is how `month` and `budget` count.

**`month [YYYY-MM]`** returns, from the app's own figures:

| Field | App command |
|---|---|
| `result` (income, spent, left: this month and the month before; `average_spent_per_finished_month`, the app's average over the finished months of the last 12, from the first one with records on) | `get_month_balance` (asked from 12 months back) |
| `largest` (the biggest income and the biggest spending, one each) | `get_month_balance` (`income_mark`, `spent_mark`) |
| `facts` (the app's findings: `top_category`, `overspent`, `lifestyle_creep` (running month only), ...; `spent_up`, `spent_down`, `saved` are left out of a running month) | `get_report_overview` |
| `pace` (a running month against the same day of the last, forecast, `growth`; not shown when the app's pace is of another month) | `get_month_pace` |
| `categories` (`spending`: only the `fixed` and `daily` groups, each with `total`, its biggest `rows` (`--top` per group) and `more`; `biggest`: the app's own top across groups; `savings` apart; `other`; `income`; `no_spending_yet` for the fixed and daily rows that had spending the month before and none yet. A past month's rows carry `change_pct`; a running month's do not) | `get_report` kind `categories` |
| `plan` (planned against actual by group, `free`, rows still `ahead` or `overdue`, `skipped_no_rate`) | `get_month_flow` |
| `limits_over` (running month only; a row has `period`, `used_ratio`, `over`, `not_valued`) | `get_budget_status` |
| `personal_inflation` (when the app has a figure: `change_pct` over `span_months`, and `official_yearly`, which covers a whole year) | `get_personal_inflation` |
| `missing` | see below |

`relation` is `current`, `past` or `future`; `has_data` is the app's own flag from its overview (false: it finds nothing
to analyse). For the running month `facts` and the category rows leave out the comparisons of a partial month with the
whole one before and `pace` carries the fair one. `month` counts by the operation's period (`basis: period`, the app's
default), `operations --month` by the money date unless `--by-period`.

**`missing`** (F4): an agent without a right in one area still gets the rest. Each part it could not read is listed
`{"part", "command", "reason": "no read right", "switch_on": ["contacts"]}`; a part that failed lists its `error`. Several
reads need Contacts as well as their own area (`get_report`, `get_month_flow`: `also_reads`), and Contacts starts closed.

**`accounts`** (`get_store_tree`, `get_net_worth`): per account `balance.own` and `balance.with_sub_accounts` in the base
currency (named once as `base_currency`; when the net worth cannot be read it is unknown and `base_currency_note` says
so), `holds_with_sub_accounts` per currency, and the app's `net_worth`. Nothing is summed by the client; a part the agent
may not read goes under `missing`. Archived accounts are left out unless `--archived`. The name lists the other commands
need (accounts, categories) are read as parts too: one that fails is a `missing` entry, not silence.

**Purchase lines.** `--item "title=total"` or `"title=total for quantity"`: the amount is the **total of the whole line**
(`PurchaseItem.price`), so two milks at 2.50 each are `Milk 1l=5.00 for 2`. The client does not multiply; `*` is refused
with `BAD_ARGS`.

**An unknown outcome.** A write that ends with `CLIENT_TIMEOUT`, `AGENT_TIMEOUT`, `CONNECTION_CLOSED`, `IO`, `BAD_ANSWER`
or `UNKNOWN` may already be saved: the error says so. Check `operations` before repeating an `add`. After a time-out or a
broken connection the client makes no more calls on that connection (a late answer would be read as the next one's), and
each answer's id is compared with its request's: the remaining parts of a command go to `missing` as
`CONNECTION_BROKEN`.

**Writing** asks the app the same way the window does, so the app validates; `--dry` prints the exact call
(`{"dry": true, "call": {"command", "args"}}`) and sends nothing. `categorize` replaces the operation's categories with
the one given, prints the previous ones (and `undo_call`, the exact `set_transaction_categories` call that restores all of them), and (it is a bulk change) waits for the owner's «Разрешить». The client refuses
by itself: a negative, zero or malformed amount, a flag that does not apply (`--to` outside a transfer, `--counterparty`
on a transfer, `--item` outside an expense), a currency that is not a known fiat code (`UNKNOWN_CURRENCY`; the currencies of
ISO 4217, and the fiat currency of any account in the vault),
an account that does not hold plain money (`ACCOUNT_NOT_FIAT`: only cash and bank accounts bound to any currency or one
fiat currency), an account bound to another currency (`CURRENCY_MISMATCH`), an account the crypto module reads
(`CRYPTO_ACCOUNT`; annotate its operations in the app), a malformed month or day. An id that is also another account's
exact name is `AMBIGUOUS`. An error has
`candidates` where a name was `AMBIGUOUS` or `NOT_FOUND`.

## The skill for an agent

`kopek-cli skill` prints a `SKILL.md` shipped inside the binary, so it always fits the installed version; the dev client
`kopek-dev-cli skill` prints it with its own name (and the dev Flatpak id). For Claude Code:

```bash
mkdir -p ~/.claude/skills/kopek && kopek-cli skill > ~/.claude/skills/kopek/SKILL.md
```

Run it again after an update. Under Flatpak: `flatpak run --command=kopek-cli io.kopek.Kopek skill > ...`.

## Exit codes

| Code | Meaning | Error codes |
|---|---|---|
| 0 | done | |
| 1 | other: app not found, connection broken, time-out, busy | `APP_NOT_FOUND`, `APP_NOT_TRUSTED` (the socket is served by another user or names another path), `AGENT_TIMEOUT`, `AGENT_BUSY`, `CLIENT_TIMEOUT`, `CONNECTION_BROKEN`, `KEY_MODE`, `UNKNOWN`, … |
| 2 | refused: not paired, no right, closed command, pairing closed | `AGENT_UNKNOWN`, `NOT_PAIRED`, `AGENT_FORBIDDEN`, `AGENT_CLOSED`, `AGENT_PAIRING_CLOSED`, `AGENT_PAIRING_BUSY` |
| 3 | the owner refused, did not answer in time, or the allowed change came out different | `AGENT_REFUSED`, `AGENT_CHANGED_SINCE`, `AGENT_PAIRING_TIMEOUT` |
| 4 | the vault is locked or another vault is open | `REQUIRES_UNLOCK`, `AGENT_VAULT_CHANGED` |
| 5 | bad arguments, unknown command, usage, a name that is unknown or fits two, a wrong currency | `BAD_ARGS` (a bad month, day, amount, negative amount), `BAD_REQUEST`, `INVALID_INPUT`, `UNKNOWN_COMMAND`, `USAGE`, `NOT_FOUND`, `AMBIGUOUS`, `CURRENCY_MISMATCH`, `CRYPTO_ACCOUNT`, `UNKNOWN_CURRENCY`, `ACCOUNT_NOT_FIAT` |

## Where it looks for the app

One socket per running instance, `agent-<pid>.sock`, in the first places that exist (dev names in brackets):

- Flatpak: `$XDG_RUNTIME_DIR/app/io.kopek.Kopek/` (`dev.kopek.Kopek`);
- native: `$XDG_RUNTIME_DIR/kopek/` (`kopek-dev/`);
- without `XDG_RUNTIME_DIR`: `<cache>/io.kopek.desktop/agent-sockets/` (`dev.kopek.desktop`), the cache being
  `$XDG_CACHE_HOME` or `~/.cache` (`~/Library/Caches` on macOS).

Sockets of processes that no longer run are skipped. A Flatpak app numbers its socket inside its sandbox (its Flatpak
instance id; its pid there means nothing outside), so a socket in the Flatpak place is checked by connecting to it, from
the host as well as from `flatpak run --command=kopek-cli`, where `$XDG_RUNTIME_DIR/app/<flatpak id>/` is the same
directory.

## Security

- **The key file is readable by any program of the same OS user.** Pairing tells agents apart and lets the owner revoke
  one; it does not isolate them from each other or from other programs you run.
- **What you read is sent to your model provider.** An agent passes the answers of its calls to the model it runs on:
  give it read rights only for the areas you are ready to share.
- The app answers only its own OS user, binds a connection to the vault open now, and a signature is good for one
  connection only.

## Development

```bash
cargo test -p kopek-cli                                # unit tests + tests/e2e.rs (a stand-in socket in a temp dir)
cargo clippy -p kopek-cli --all-targets -- -D warnings
```

Tests never touch a real Kopek instance: the end-to-end test runs the built `kopek-dev-cli` against a stand-in server
in a temp directory with invented data. Against the app's real socket server (real pairing, rights and «Разрешить»,
a temp vault):

```bash
cargo test -p trade-app --lib cli_e2e -- --ignored   # builds kopek-dev-cli into <target>/kopek-cli-e2e (the one binary test)
cargo test -p trade-app --lib cli_use                # month, reads and writes on the sandbox's demo vault: in the ordinary suite
```

The `cli_use` tests run in the ordinary `cargo test -p trade-app --lib`: the client is a library with an injectable `Env`,
so they call `kopek_cli::execute` in the test process (`kopek-cli` is a dev-dependency of the app crate). They run the client against the real server and the real app commands on the sandbox's demo vault
(`kopek_usecases::sandbox`) and compares every figure of `month` with the app commands. The commands that take the Wry
`AppHandle` only to read the time zone cannot run on the mock runtime; the test answers them with stand-ins that call the
same core functions, and `stand_in_arguments_match_the_commands` keeps their argument names equal to the real ones.
`KOPEK_MONTH_DEMO_OUT=<file>` saves the demo `month` answer.
