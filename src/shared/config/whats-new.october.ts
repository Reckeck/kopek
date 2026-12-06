/** `What's new` of October and early November 2026, moved out of `whats-new.ts` (its size limit). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OCTOBER: WhatsNewEntry[] = [
  {
    id: 'togetherEvents',
    date: '2026-10-29',
    points: [
      { key: 'create', route: 'money-together' },
      { key: 'items', route: 'money-together-event' },
      { key: 'split', route: 'money-together-event' },
      { key: 'guests', route: 'money-together-event' },
      { key: 'payment', route: 'money-operations' },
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
    points: [{ key: 'field', route: 'money-operations' }, { key: 'note' }],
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
      { key: 'forMonth', route: 'money-operations' },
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
    points: [{ key: 'tiles' }, { key: 'table', route: 'money-wealth' }],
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
      { key: 'sum', route: 'money-operations' },
      { key: 'exchange', route: 'money-operations' },
      { key: 'incomplete', route: 'money' },
      { key: 'stale', route: 'dashboard' },
      { key: 'palette' },
    ],
  },
  {
    id: 'newWallets',
    date: '2026-10-24',
    points: [
      { key: 'table', route: 'money-wealth' },
      { key: 'wizard', route: 'money-wealth' },
      { key: 'pages', route: 'money-wealth' },
      { key: 'utilities', route: 'money-wealth' },
      { key: 'reconcile', route: 'money-wealth' },
    ],
  },
  {
    id: 'newFiles',
    date: '2026-10-24',
    points: [
      { key: 'attach', route: 'money-operations' },
      { key: 'filter', route: 'money-operations' },
      { key: 'goal', route: 'money' },
      { key: 'delete', route: 'money' },
    ],
  },
  {
    id: 'newOps',
    date: '2026-10-24',
    points: [
      { key: 'select', route: 'money-operations' },
      { key: 'calendar', route: 'money-operations' },
      { key: 'contacts', route: 'money-operations' },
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
      { key: 'menu', route: 'money-operations' },
      { key: 'auto', route: 'money-operations' },
    ],
  },
  {
    id: 'newMoney',
    date: '2026-10-23',
    points: [
      { key: 'where', route: 'money-where' },
      { key: 'plan', route: 'money' },
      { key: 'wealth', route: 'money-wealth' },
      { key: 'calculator' },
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
      { key: 'month', route: 'money' },
      { key: 'automations', route: 'automations' },
    ],
  },
]
