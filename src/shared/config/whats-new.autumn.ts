/** `What's new` of 21–22 October (the 22nd entries first): after the newest entries, before the older archive. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_AUTUMN: WhatsNewEntry[] = [
  {
    id: 'vaultSetup',
    date: '2026-10-22',
    points: [{ key: 'currency' }],
  },
  {
    id: 'dashboardNew',
    date: '2026-10-22',
    points: [
      { key: 'today', route: 'dashboard' },
      { key: 'widgets', route: 'dashboard' },
      { key: 'scenario', route: 'dashboard' },
      { key: 'reset', route: 'dashboard' },
    ],
  },
  {
    id: 'dashboardWidgets',
    date: '2026-10-22',
    points: [
      { key: 'month', route: 'dashboard' },
      { key: 'limits', route: 'dashboard' },
      { key: 'upcoming', route: 'dashboard' },
      { key: 'markets', route: 'dashboard' },
    ],
  },
  {
    id: 'dashboardTiles',
    date: '2026-10-22',
    points: [
      { key: 'period', route: 'dashboard' },
      { key: 'merged', route: 'dashboard' },
      { key: 'size', route: 'dashboard' },
    ],
  },
  {
    id: 'entityNavigation',
    date: '2026-10-22',
    points: [
      { key: 'palette', route: 'dashboard' },
      { key: 'pinned', route: 'money-operations' },
      { key: 'wallet', route: 'money-wealth' },
      { key: 'drill', route: 'money' },
    ],
  },
  {
    id: 'workflowTemplates',
    date: '2026-10-22',
    points: [
      { key: 'gallery', route: 'automations' },
      { key: 'confirm', route: 'automations' },
      { key: 'nodes', route: 'automations' },
    ],
  },
  {
    id: 'dataSources',
    date: '2026-10-22',
    points: [
      { key: 'pick', route: 'settings-sources' },
      { key: 'uses', route: 'settings-sources' },
      { key: 'guard', route: 'settings-sources' },
      { key: 'workflows', route: 'automations' },
    ],
  },
  {
    id: 'propertyLinks',
    date: '2026-10-22',
    points: [
      { key: 'field', route: 'money-operations' },
      { key: 'rent', route: 'automations' },
      { key: 'summary', route: 'money-wealth' },
    ],
  },
  {
    id: 'propertyValuations',
    date: '2026-10-22',
    points: [
      { key: 'history', route: 'wallet' },
      { key: 'rule', route: 'wallet' },
      { key: 'purchase', route: 'wallet' },
    ],
  },
  {
    id: 'propertyTypes',
    date: '2026-10-22',
    points: [
      { key: 'types', route: 'wallet' },
      { key: 'car', route: 'wallet' },
      { key: 'taxes', route: 'automations-reminders' },
    ],
  },
  {
    id: 'bonuses',
    date: '2026-10-22',
    points: [
      { key: 'tab', route: 'transactions-bonuses' },
      { key: 'wallets', route: 'transactions-bonuses' },
    ],
  },
  {
    id: 'assetClasses',
    date: '2026-10-21',
    points: [
      { key: 'advisor', route: 'money-wealth' },
      { key: 'wallet', route: 'wallet' },
      { key: 'networth', route: 'dashboard' },
    ],
  },
  { id: 'health', date: '2026-10-21', points: [{ key: 'light', route: 'money' }] },
  {
    id: 'passive',
    date: '2026-10-21',
    points: [
      { key: 'categories', route: 'settings:accounting:categories' },
      { key: 'flag', route: 'settings:accounting:categories' },
    ],
  },
  { id: 'loanKinds', date: '2026-10-21', points: [{ key: 'networth', route: 'dashboard' }] },
  {
    id: 'emergency',
    date: '2026-10-21',
    points: [
      { key: 'essential', route: 'settings:accounting:categories' },
      { key: 'fund', route: 'wallet' },
    ],
  },
]
