import type { RouteRecordRaw } from 'vue-router'

const page = (name: string) => () => import('@/pages/settings').then((module) => module[name as keyof typeof module])

/**
 * «Настройки» (mockup page 12): the list (a section of it in `?section=` on a desktop), then the screens its rows open,
 * each under its own title.
 */
export const settingsRoutes: RouteRecordRaw[] = [
  {
    path: 'settings',
    name: 'settings',
    component: page('SettingsPage'),
    meta: { i18n: 'settingsShell.title' },
  },
  {
    path: 'settings/security',
    name: 'settings-security',
    component: page('SecurityPage'),
    meta: { i18n: 'settingsScreen.protection' },
  },
  {
    path: 'settings/backups',
    name: 'settings-backups',
    component: page('BackupsPage'),
    meta: { i18n: 'settingsScreen.backups' },
  },
  {
    path: 'settings/sync',
    name: 'settings-sync',
    component: page('SyncPage'),
    meta: { i18n: 'settingsScreen.section.sync' },
  },
  {
    path: 'settings/sync/history',
    name: 'settings-sync-history',
    component: page('SyncHistoryPage'),
    meta: { i18n: 'settingsScreen.syncHistory' },
  },
  {
    path: 'settings/notifications',
    name: 'settings-notifications',
    component: page('NotificationsPage'),
    meta: { i18n: 'settingsScreen.notifications' },
  },
  {
    // «Курсы» (owner, 27.11, Q20): the followed rates — fiat, then coins with the crypto module on.
    path: 'settings/rates',
    name: 'settings-rates',
    component: page('RatesPage'),
    meta: { i18n: 'settingsRates.title' },
  },
  {
    path: 'settings/sources',
    name: 'settings-sources',
    component: page('SourcesPage'),
    meta: { i18n: 'settingsScreen.sources' },
  },
]
