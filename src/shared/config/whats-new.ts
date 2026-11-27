/**
 * `What's new`: what changed for the user, newest first. Shown once after an
 * update (seen ids live in the app settings), and kept in the learning
 * centre. Every visible change of behaviour adds a point here — see the
 * `onboarding` skill. Texts: `whatsNew.<id>.title` and
 * `whatsNew.<id>.<point>` in both locales.
 */
import type { WhatsNewEntry } from './whats-new.types'
// The extension lets tests/checks/onboarding.check.ts load this file.
import { WHATS_NEW_ACCOUNT_SETTINGS } from './whats-new.account-settings.ts'
import { WHATS_NEW_ARCHIVE } from './whats-new.archive.ts'
import { WHATS_NEW_AUTUMN } from './whats-new.autumn.ts'
import { WHATS_NEW_CATEGORIES } from './whats-new.categories.ts'
import { WHATS_NEW_CRYPTO_MODULE } from './whats-new.crypto-module.ts'
import { WHATS_NEW_CRYPTO_NETWORK } from './whats-new.crypto-network.ts'
import { WHATS_NEW_GOAL_SCREEN } from './whats-new.goal-screen.ts'
import { WHATS_NEW_ASSET_SCREEN } from './whats-new.asset-screen.ts'
import { WHATS_NEW_CAPITAL } from './whats-new.capital.ts'
import { WHATS_NEW_AUTOMATIONS } from './whats-new.automations.ts'
import { WHATS_NEW_NOVEMBER } from './whats-new.november.ts'
import { WHATS_NEW_SETTINGS } from './whats-new.settings.ts'
import { WHATS_NEW_QUICK_ADD } from './whats-new.quick-add.ts'
import { WHATS_NEW_CONTACTS } from './whats-new.contacts.ts'
import { WHATS_NEW_CHART_SPAN } from './whats-new.chart-span.ts'
import { WHATS_NEW_CONTEXT_MENU } from './whats-new.context-menu.ts'
import { WHATS_NEW_CALENDAR } from './whats-new.calendar.ts'
import { WHATS_NEW_ACCOUNT_PICKER } from './whats-new.account-picker.ts'
import { WHATS_NEW_PROFILE } from './whats-new.profile.ts'
import { WHATS_NEW_BUDGET_ONE } from './whats-new.budget-one.ts'

export type { WhatsNewEntry, WhatsNewPoint } from './whats-new.types'

export const WHATS_NEW: WhatsNewEntry[] = [
  ...WHATS_NEW_BUDGET_ONE,
  ...WHATS_NEW_PROFILE,
  ...WHATS_NEW_ACCOUNT_PICKER,
  ...WHATS_NEW_CALENDAR,
  ...WHATS_NEW_CRYPTO_MODULE,
  ...WHATS_NEW_CONTEXT_MENU,
  ...WHATS_NEW_CHART_SPAN,
  ...WHATS_NEW_CATEGORIES,
  ...WHATS_NEW_ACCOUNT_SETTINGS,
  ...WHATS_NEW_CONTACTS,
  ...WHATS_NEW_QUICK_ADD,
  ...WHATS_NEW_SETTINGS,
  ...WHATS_NEW_CAPITAL,
  ...WHATS_NEW_AUTOMATIONS,
  ...WHATS_NEW_ASSET_SCREEN,
  ...WHATS_NEW_GOAL_SCREEN,
  {
    id: 'budgetCategory',
    date: '2026-11-27',
    points: [
      { key: 'category', route: 'money' },
      { key: 'overspend', route: 'money' },
      { key: 'where', route: 'money-where' },
    ],
  },
  {
    id: 'budgetPace',
    date: '2026-11-27',
    points: [
      { key: 'pace', route: 'money-pace' },
      { key: 'limit', route: 'money' },
      { key: 'limits', route: 'money' },
    ],
  },
  {
    id: 'budgetMonth',
    date: '2026-11-27',
    points: [
      { key: 'categories', route: 'money' },
      { key: 'transfers', route: 'money' },
      { key: 'plan', route: 'money' },
      { key: 'months', route: 'money' },
    ],
  },
  {
    id: 'opsMore',
    date: '2026-11-27',
    points: [
      { key: 'chart', route: 'transactions' },
      { key: 'parts', route: 'transactions' },
      { key: 'chain', route: 'transactions' },
      { key: 'day', route: 'transactions-calendar' },
      { key: 'planned', route: 'transactions-calendar' },
    ],
  },
  {
    id: 'opsPick',
    date: '2026-11-27',
    points: [
      { key: 'pick', route: 'transactions' },
      { key: 'menu', route: 'transactions' },
      { key: 'result', route: 'transactions' },
      { key: 'export', route: 'transactions' },
      { key: 'sortOut', route: 'dashboard' },
    ],
  },
  {
    id: 'opCard',
    date: '2026-11-27',
    points: [
      { key: 'card', route: 'transactions' },
      { key: 'edit', route: 'transactions' },
    ],
  },
  {
    id: 'home',
    date: '2026-11-26',
    points: [{ key: 'screen', route: 'dashboard' }],
  },
  {
    id: 'themes',
    date: '2026-11-26',
    points: [{ key: 'picker', route: 'settings:app' }],
  },
  ...WHATS_NEW_CRYPTO_NETWORK,
  ...WHATS_NEW_NOVEMBER,
  {
    id: 'togetherEvents',
    date: '2026-10-29',
    points: [
      { key: 'create', route: 'money-together' },
      { key: 'items', route: 'money-together-event' },
      { key: 'split', route: 'money-together-event' },
      { key: 'guests', route: 'money-together-event' },
      { key: 'payment', route: 'transactions' },
      { key: 'sidebar', route: 'dashboard' },
    ],
  },
  {
    id: 'togetherSettle',
    date: '2026-10-29',
    points: [
      { key: 'settle', route: 'money-together-event' },
      { key: 'payShare', route: 'money-together-event' },
      { key: 'share', route: 'money-together-event' },
      { key: 'contact', route: 'contacts' },
      { key: 'dashboard', route: 'dashboard' },
    ],
  },
  {
    id: 'quickContacts',
    date: '2026-10-29',
    points: [{ key: 'create' }, { key: 'fillIn', route: 'contacts' }],
  },
  {
    id: 'amountCalculator',
    date: '2026-10-29',
    points: [{ key: 'field', route: 'transactions' }, { key: 'note' }],
  },
  {
    id: 'appIcon',
    date: '2026-10-29',
    points: [{ key: 'icon' }],
  },
  {
    id: 'twoPayouts',
    date: '2026-10-28',
    points: [
      { key: 'payouts', route: 'automations' },
      { key: 'forMonth', route: 'transactions' },
    ],
  },
  {
    id: 'homeFixes',
    date: '2026-10-28',
    points: [
      { key: 'changes', route: 'dashboard' },
      { key: 'leftToday', route: 'dashboard' },
      { key: 'categories', route: 'settings:accounting:categories' },
    ],
  },
  {
    id: 'subAccountTiles',
    date: '2026-10-28',
    points: [{ key: 'tiles' }, { key: 'table', route: 'stores' }],
  },
  {
    id: 'newSettings',
    date: '2026-10-25',
    points: [
      { key: 'settings', route: 'settings:app' },
      // The sign-in screen exists only before a vault is open: no link.
      { key: 'login' },
      { key: 'plain', route: 'settings:vault' },
      { key: 'sandbox' },
      { key: 'history', route: 'settings:sync:sync-history' },
      { key: 'pair', route: 'settings:sync:sync-devices' },
    ],
  },
  {
    id: 'newAutomations',
    date: '2026-10-25',
    points: [
      { key: 'mine', route: 'automations' },
      { key: 'card', route: 'automations' },
      { key: 'journal', route: 'automations-journal' },
      { key: 'wizard', route: 'automations' },
      { key: 'scheme', route: 'workflow-new' },
      { key: 'emulate', route: 'workflow-new' },
      { key: 'import', route: 'automations' },
    ],
  },
  {
    id: 'newCurrency',
    date: '2026-10-24',
    points: [
      { key: 'roles' },
      { key: 'sum', route: 'transactions' },
      { key: 'exchange', route: 'transactions' },
      { key: 'incomplete', route: 'money' },
      { key: 'stale', route: 'dashboard' },
      { key: 'palette' },
    ],
  },
  {
    id: 'newWallets',
    date: '2026-10-24',
    points: [
      { key: 'table', route: 'stores' },
      { key: 'wizard', route: 'stores' },
      { key: 'pages', route: 'stores' },
      { key: 'utilities', route: 'stores' },
      { key: 'reconcile', route: 'stores' },
    ],
  },
  {
    id: 'newFiles',
    date: '2026-10-24',
    points: [
      { key: 'attach', route: 'transactions' },
      { key: 'filter', route: 'transactions' },
      { key: 'goal', route: 'money' },
      { key: 'delete', route: 'money' },
    ],
  },
  {
    id: 'newOps',
    date: '2026-10-24',
    points: [
      { key: 'select', route: 'transactions' },
      { key: 'calendar', route: 'transactions' },
      { key: 'contacts', route: 'transactions' },
      { key: 'form' },
    ],
  },
  {
    id: 'newPaths',
    date: '2026-10-23',
    points: [
      { key: 'glance', route: 'dashboard' },
      { key: 'back', route: 'money' },
      { key: 'palette' },
      { key: 'menu', route: 'transactions' },
      { key: 'auto', route: 'transactions' },
    ],
  },
  {
    id: 'newMoney',
    date: '2026-10-23',
    points: [
      { key: 'where', route: 'money-where' },
      { key: 'plan', route: 'money' },
      { key: 'wealth', route: 'money-wealth' },
      { key: 'calculator', route: 'money-calculator' },
    ],
  },
  {
    id: 'newHome',
    date: '2026-10-23',
    points: [
      { key: 'figures', route: 'dashboard' },
      { key: 'tasks', route: 'dashboard' },
      { key: 'changes', route: 'dashboard' },
      { key: 'widgets', route: 'dashboard' },
    ],
  },
  {
    id: 'newShell',
    date: '2026-10-23',
    points: [
      { key: 'sections', route: 'dashboard' },
      { key: 'fold', route: 'dashboard' },
      { key: 'spending', route: 'money' },
      { key: 'month', route: 'money-month' },
      { key: 'automations', route: 'automations' },
    ],
  },
  {
    id: 'vaultSetup',
    date: '2026-10-22',
    points: [{ key: 'currency' }],
  },
  ...WHATS_NEW_AUTUMN,
  ...WHATS_NEW_ARCHIVE,
]
