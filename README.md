<div align="center">

<img src="crates/app/icons/prod/128x128.png" alt="Kopek logo" width="120" height="120">

# Kopek

**Track crypto and fiat wallets, budgets and shared expenses. Local-first, encrypted, no account.**

[![CI](https://img.shields.io/github/actions/workflow/status/Reckeck/kopek/ci.yml?branch=development&label=CI&logo=github)](https://github.com/Reckeck/kopek/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Reckeck/kopek?include_prereleases&sort=semver)](https://github.com/Reckeck/kopek/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20Windows%20%7C%20macOS%20%7C%20Android-informational)](#install)

[Download](#install) · [Docs](docs/user-guide.md) · [Report a bug](https://github.com/Reckeck/kopek/issues) · [Русский](README.ru.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dashboard-dark.png">
  <img src="docs/images/dashboard-light.png" alt="Kopek Home: what you can spend today, capital, the next payment, to-dos, the week ahead and accounts, with the sidebar on the left" width="900">
</picture>

</div>

## What it is

Kopek keeps all your money in one place on your own device: cash, bank accounts, savings, property, loans, crypto
wallets and exchanges. Your data lives in a single encrypted file (the vault). Nothing is uploaded and there is no
sign-up.

The app has six sections in the sidebar: **Home**, **Operations**, **Budget**, **People**, **Capital** and
**Automations**; Settings and the lock sit at the bottom. **New operation** and the search (**Ctrl+K**, with
commands and help) are always at hand. On a phone the sections are a bottom bar. One screen is one reading column;
a click on a row opens its details in a panel next to it.

## Features

- **Home** - what you can spend today, capital and its change, the next payment, the lowest balance in 30 days, "To do" questions, the next 7 days, accounts and recent operations. Choose the blocks with "Customize".
- **Accounts and capital** - cash, banks, savings and deposits, crypto wallets and exchanges, property and loans, with sub-accounts and envelopes that set money aside. Capital shows what it is made of by class, with history, a valuation of property and a service log for a car.
- **Operations** - income, expenses, transfers and exchanges with categories, people and a calendar. An operation can be "for" a period (a salary paid in November for October), spread over months, saved as a template, planned or marked "in transit", and an income can be split across accounts, envelopes and goals.
- **Receipt amount and cashback** - a purchase can carry the receipt amount in another currency (with the card's rate against the rate of the day) and a cashback by the card's rule, counted net in the budget.
- **Budget** - the month's pace, limits by category, goals, "Where it went", regular payments with a calendar and utilities, categories with rules, and a switch between reading by period or by money date.
- **People and shared expenses** - who owes whom, debts and reminders, contacts with requisites, and events where you plan, split the bill and settle up.
- **Taxes and documents** - optional blocks for self-employed, sole traders and personal taxes (deadlines, a reserve, exports for the accountant) and invoices, acts and contracts with country templates.
- **Taxes paid** - taxes on a receipt, tax withheld from an income (gross and net), a "Taxes" view of what you paid, and crypto trades for the tax return.
- **Automations** - regular payments and incomes, reminders, price alerts, schemes built from blocks, a journal of runs and your own data sources.
- **Crypto module** - coins, DeFi positions and operations read from public addresses and a read-only Bybit key (the client has no order endpoints); it is on at protection level 3 and can be turned off.
- **Offline prices and rates** - a price and FX cache that keeps working without a network, totals in your main currency.
- **Device sync** - optional peer-to-peer sync over the local network, off by default ([docs/sync.md](docs/sync.md)).
- **Look and platforms** - Linux, Windows, macOS and Android; Russian and English, light and dark, color themes and your own themes.

Everything is explained in the [user guide](docs/user-guide.md); the app also has a sandbox with made-up data and short tours on every screen.

<table>
  <tr>
    <td width="68%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/together-dark.png">
        <img src="docs/images/together-light.png" alt="A shared event in People: purchases, who pays whom and the plan">
      </picture>
    </td>
    <td width="32%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/phone-dark.png">
        <img src="docs/images/phone-light.png" alt="Home on a phone">
      </picture>
    </td>
  </tr>
</table>

The screenshots show the Russian interface on a demo vault (made-up data).

## Privacy and security model

- One local vault file, encrypted at rest with XChaCha20-Poly1305; the key comes from your password through Argon2id (64 MiB, 3 iterations). A wrong password or a modified file never yields data.
- No telemetry, no analytics, no account. The app has no server of its own.
- Network use: public price and FX sources (CoinGecko, CoinCap, Binance, open.er-api.com, Frankfurter), public block explorers for transaction hints, and Bybit if you add a key. Requests carry asset identifiers, dates and, for explorer hints, the transaction hash you typed; never your balances or password. Local-network sync uses an encrypted channel and stays off until you enable it.
- There is no password recovery. If you lose the password, the data is gone. Back up the vault file.
- Details and known limits: [docs/security.md](docs/security.md). Where the vault file lives on each OS: [docs/storage-platforms.md](docs/storage-platforms.md).

## Install

| Platform | Download |
|---|---|
| Windows | [NSIS installer or MSI](https://github.com/Reckeck/kopek/releases/latest) |
| macOS | [.dmg](https://github.com/Reckeck/kopek/releases/latest), universal (Apple silicon and Intel) |
| Linux | [AppImage, .deb, .rpm](https://github.com/Reckeck/kopek/releases/latest), Flatpak bundle, Arch: `yay -S kopek-bin` |
| Android 7.0+ | [APK](https://github.com/Reckeck/kopek/releases/latest) (sideload), signed with the project key |

- Windows installers and the macOS build are **not code-signed**. Windows SmartScreen and macOS Gatekeeper will warn on first launch; on macOS use right-click, Open.
- Two channels install side by side: **release** builds (`X.Y.Z`, from `main`) and **Dev** pre-releases (`X.Y.Z-N`, from `development`). The Dev app has its own name, identifier and vault location.

## Build from source

Requirements: [mise](https://mise.jdx.dev) (installs Node, pnpm and Rust) and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

```bash
git clone https://github.com/Reckeck/kopek && cd kopek
mise install
mise run setup        # pnpm install + cargo fetch
mise run dev          # Tauri dev; `pnpm dev` runs the UI on a mock backend (password: secret)
mise run check        # the full gate: lint, types, tests, clippy, platforms
```

Architecture and packaging: [docs/architecture.md](docs/architecture.md), [docs/ci.md](docs/ci.md).

## Contributing

Issues and pull requests are welcome. Branches, Conventional Commits and the checks are in
[CONTRIBUTING.md](CONTRIBUTING.md). Translations live in `src/shared/config/i18n/locales/{ru,en}.json`.

## Security

Do not open public issues for vulnerabilities. Use GitHub private vulnerability reporting
(Security tab, Report a vulnerability). See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).

## Acknowledgements

[Tauri](https://tauri.app), [Vue](https://vuejs.org), [TanStack Query](https://tanstack.com/query),
[Apache ECharts](https://echarts.apache.org), [reka-ui](https://reka-ui.com) and
[shadcn-vue](https://www.shadcn-vue.com), [RustCrypto](https://github.com/RustCrypto) (argon2, chacha20poly1305),
and the free data providers CoinGecko, CoinCap, Binance, open.er-api.com and Frankfurter.
