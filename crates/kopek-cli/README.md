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

## Exit codes

| Code | Meaning | Error codes |
|---|---|---|
| 0 | done | |
| 1 | other: app not found, connection broken, time-out, busy | `APP_NOT_FOUND`, `APP_NOT_TRUSTED` (the socket is served by another user or names another path), `AGENT_TIMEOUT`, `AGENT_BUSY`, `CLIENT_TIMEOUT`, `KEY_MODE`, `UNKNOWN`, … |
| 2 | refused: not paired, no right, closed command, pairing closed | `AGENT_UNKNOWN`, `NOT_PAIRED`, `AGENT_FORBIDDEN`, `AGENT_CLOSED`, `AGENT_PAIRING_CLOSED`, `AGENT_PAIRING_BUSY` |
| 3 | the owner refused, did not answer in time, or the allowed change came out different | `AGENT_REFUSED`, `AGENT_CHANGED_SINCE`, `AGENT_PAIRING_TIMEOUT` |
| 4 | the vault is locked or another vault is open | `REQUIRES_UNLOCK`, `AGENT_VAULT_CHANGED` |
| 5 | bad arguments, unknown command, usage | `BAD_ARGS`, `BAD_REQUEST`, `INVALID_INPUT`, `UNKNOWN_COMMAND`, `USAGE` |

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
cargo test -p trade-app --lib cli_e2e -- --ignored   # builds kopek-dev-cli into <target>/kopek-cli-e2e
```
