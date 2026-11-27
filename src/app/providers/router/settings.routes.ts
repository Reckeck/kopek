import type { RouteRecordRaw } from 'vue-router'

const page = (name: string) => () => import('@/pages/settings').then((module) => module[name as keyof typeof module])

/**
 * «Настройки» (mockup page 12): the list (a section of it in `?section=`; a phone shows one alone — the
 * protection, backups, sync, notifications and sources screens are sections since Q33), then the rates screen.
 */
export const settingsRoutes: RouteRecordRaw[] = [
  {
    path: 'settings',
    name: 'settings',
    component: page('SettingsPage'),
    meta: { i18n: 'settingsShell.title' },
  },
  {
    // «Курсы» (owner, 27.11, Q20): the followed rates — fiat, then coins with the crypto module on.
    path: 'settings/rates',
    name: 'settings-rates',
    component: page('RatesPage'),
    meta: { i18n: 'settingsRates.title' },
  },
]
