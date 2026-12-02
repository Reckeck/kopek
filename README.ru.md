<div align="center">

<img src="crates/app/icons/prod/128x128.png" alt="Логотип Kopek" width="120" height="120">

# Kopek

**Учёт крипто- и обычных кошельков, бюджета и общих трат. Всё локально, под шифрованием, без аккаунта.**

[![CI](https://img.shields.io/github/actions/workflow/status/Reckeck/kopek/ci.yml?branch=development&label=CI&logo=github)](https://github.com/Reckeck/kopek/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Reckeck/kopek?include_prereleases&sort=semver)](https://github.com/Reckeck/kopek/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20Windows%20%7C%20macOS%20%7C%20Android-informational)](#установка)

[Скачать](#установка) · [Документация](docs/user-guide.md) · [Сообщить об ошибке](https://github.com/Reckeck/kopek/issues) · [English](README.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dashboard-dark.png">
  <img src="docs/images/dashboard-light.png" alt="Главная Kopek: сколько можно потратить сегодня, капитал, ближайший платёж, что нужно сделать, неделя вперёд и счета; слева боковое меню" width="900">
</picture>

</div>

## Что это

Kopek собирает все ваши деньги в одном месте на вашем устройстве: наличные, банковские счета, накопления,
имущество, кредиты, крипто-кошельки и биржи. Данные лежат в одном зашифрованном файле (vault). Ничего не
выгружается в облако, регистрации нет.

В боковом меню шесть разделов: **Главная**, **Операции**, **Бюджет**, **Люди**, **Капитал** и **Автоматизации**;
внизу - Настройки и блокировка. **Новая операция** и поиск (**Ctrl+K**, с командами и справкой) всегда под рукой.
На телефоне разделы собраны в нижней панели. Экран - одна колонка для чтения; щелчок по строке открывает
подробности в панели рядом.

## Возможности

- **Главная** - сколько можно потратить сегодня, капитал и его изменение, ближайший платёж, минимальный остаток за 30 дней, вопросы «Нужно сделать», ближайшие 7 дней, счета и недавние операции. Какие блоки показывать, выбирается в «Настроить».
- **Счета и капитал** - наличные, банки, накопления и вклады, крипто-кошельки и биржи, имущество и кредиты, с субсчетами и конвертами, которые откладывают деньги. Капитал показывает, из чего он состоит по классам, с историей, оценкой имущества и журналом обслуживания машины.
- **Операции** - доходы, расходы, переводы и обмены с категориями, людьми и календарём. Операцию можно записать «за» период (зарплата за октябрь, выплаченная в ноябре), разнести по месяцам, сохранить как шаблон, запланировать или пометить «в пути»; доход можно разложить по счетам, конвертам и целям.
- **Бюджет** - темп месяца, лимиты по категориям, цели, «Куда ушли», регулярные платежи с календарём и коммунальными, категории с правилами, переключатель «По периоду / По дате денег».
- **Люди и общие траты** - кто кому должен, долги и напоминания, контакты с реквизитами и события, где вы планируете, делите счёт и рассчитываетесь.
- **Налоги и документы** - необязательные блоки для самозанятых, ИП и личных налогов (сроки, резерв, выгрузки для бухгалтера), а также счета, акты и договоры с шаблонами по странам.
- **Сумма по чеку и кэшбэк** - к покупке можно приложить сумму из чека в другой валюте (курс карты против курса дня) и кэшбэк по правилу карты; в бюджете трата считается за вычетом пришедшего кэшбэка.
- **Сколько заплатил налогов** - налоги из чека, налог, удержанный с дохода (до и после налога), вид «Налоги» с итогом за период и крипто-сделки для 3-НДФЛ.
- **Автоматизации** - регулярные платежи и доходы, напоминания, ценовые оповещения, схемы из блоков, журнал запусков и ваши источники данных.
- **Модуль «Крипта»** - монеты, DeFi-позиции и операции из публичных адресов и ключа Bybit только для чтения (в клиенте нет эндпоинтов ордеров); включён на уровне защиты 3 и отключается.
- **Цены и курсы офлайн** - кэш цен и курсов работает без сети, итоги в основной валюте.
- **Синхронизация устройств** - необязательная, напрямую по локальной сети, по умолчанию выключена ([docs/sync.md](docs/sync.md)).
- **Вид и платформы** - Linux, Windows, macOS, Android; русский и английский, светлая и тёмная темы, цветовые темы и свои темы.

Всё описано в [руководстве](docs/user-guide.md); в приложении есть песочница с выдуманными данными и короткие туры на каждом экране.

<table>
  <tr>
    <td width="68%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/together-dark.png">
        <img src="docs/images/together-light.png" alt="Общее событие в «Люди»: покупки, кто кому должен и план">
      </picture>
    </td>
    <td width="32%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/phone-dark.png">
        <img src="docs/images/phone-light.png" alt="Главная на телефоне">
      </picture>
    </td>
  </tr>
</table>

Снимки сделаны на демо-хранилище (выдуманные данные), интерфейс на них русский.

## Приватность и безопасность

- Один локальный файл vault, зашифрован XChaCha20-Poly1305; ключ получается из пароля через Argon2id (64 МиБ, 3 прохода). Неверный пароль или изменённый файл данных не дают.
- Нет телеметрии, нет аналитики, нет аккаунта. У приложения нет собственного сервера.
- Сеть: публичные источники цен и курсов (CoinGecko, CoinCap, Binance, open.er-api.com, Frankfurter), публичные обозреватели блоков для подсказок по транзакциям и Bybit, если вы добавили ключ. В запросах - идентификаторы активов, даты и, для подсказок обозревателя, введённый вами хеш транзакции; ни балансов, ни пароля. Синхронизация по локальной сети идёт по зашифрованному каналу и выключена, пока вы её не включите.
- Восстановления пароля нет. Забыли пароль - данные потеряны. Делайте копии файла vault.
- Подробности и известные ограничения: [docs/security.md](docs/security.md). Где лежит файл vault на каждой ОС: [docs/storage-platforms.md](docs/storage-platforms.md).

## Установка

| Платформа | Загрузка |
|---|---|
| Windows | [установщик NSIS или MSI](https://github.com/Reckeck/kopek/releases/latest) |
| macOS | [.dmg](https://github.com/Reckeck/kopek/releases/latest), универсальный (Apple silicon и Intel) |
| Linux | [AppImage, .deb, .rpm](https://github.com/Reckeck/kopek/releases/latest), бандл Flatpak, Arch: `yay -S kopek-bin` |
| Android 7.0+ | [APK](https://github.com/Reckeck/kopek/releases/latest) (вручную), подписан ключом проекта |

- Установщики Windows и сборка macOS **не подписаны**. SmartScreen и Gatekeeper предупредят при первом запуске; на macOS откройте через правый клик, «Открыть».
- Два канала ставятся рядом: **релиз** (`X.Y.Z`, из `main`) и пре-релизы **Dev** (`X.Y.Z-N`, из `development`). У Dev-приложения своё имя, идентификатор и место vault.

## Сборка из исходников

Нужны [mise](https://mise.jdx.dev) (ставит Node, pnpm и Rust) и [зависимости Tauri v2](https://v2.tauri.app/start/prerequisites/) для вашей ОС.

```bash
git clone https://github.com/Reckeck/kopek && cd kopek
mise install
mise run setup        # pnpm install + cargo fetch
mise run dev          # Tauri dev; `pnpm dev` запускает UI на мок-бэкенде (пароль: secret)
mise run check        # полный гейт: линт, типы, тесты, clippy, платформы
```

Архитектура и упаковка: [docs/architecture.md](docs/architecture.md), [docs/ci.md](docs/ci.md).

## Участие в разработке

Issues и pull request приветствуются. Ветки, Conventional Commits и проверки - в
[CONTRIBUTING.md](CONTRIBUTING.md). Переводы - в `src/shared/config/i18n/locales/{ru,en}.json`.

## Безопасность

Не создавайте публичные issue об уязвимостях. Используйте приватное сообщение об уязвимости GitHub
(вкладка Security, Report a vulnerability). См. [SECURITY.md](SECURITY.md).

## Лицензия

[MIT](LICENSE).

## Благодарности

[Tauri](https://tauri.app), [Vue](https://vuejs.org), [TanStack Query](https://tanstack.com/query),
[Apache ECharts](https://echarts.apache.org), [reka-ui](https://reka-ui.com) и
[shadcn-vue](https://www.shadcn-vue.com), [RustCrypto](https://github.com/RustCrypto) (argon2, chacha20poly1305),
а также бесплатные источники данных CoinGecko, CoinCap, Binance, open.er-api.com и Frankfurter.
