import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { currencyName } from '@/entities/currency'
import { useAppUpdate } from '@/features/app-update'
import { useSyncPeers, useSyncStatus } from '@/features/vault-sync'
import { call } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { useSecurityState } from '@/shared/api/security-state'
import { currencySymbol, pluralForm } from '@/shared/lib/format'
import { useSettingsStore } from '@/shared/store/settings'

import { backupWhen, lastBackup } from '../lib/backups'
import { fullConfig } from '@/shared/lib/notice-categories'

export const BACKUPS_KEY = ['vault-backups'] as const

/** The values on the right of the rows of «Настройки» (boards 394733, 396344): one read per screen. */
export function useSettingsSummary() {
  const { t, locale } = useI18n()
  const settings = useSettingsStore()
  const security = useSecurityState()
  const categories = useCategories()
  const backups = useQuery({ queryKey: BACKUPS_KEY, queryFn: () => call<VaultBackup[]>('list_vault_backups') })
  const { status: syncStatus } = useSyncStatus()
  const { list: peers } = useSyncPeers()
  const { status: update } = useAppUpdate()

  const plural = (key: string, count: number) => t(`${key}.${pluralForm(count, locale.value)}`, { count })
  const currencyLabel = (code: string) => {
    const name = currencyName(code.toLowerCase(), locale.value) || code.toUpperCase()
    const symbol = currencySymbol(code)
    const short = name.charAt(0).toUpperCase() + name.slice(1)
    return symbol && symbol.toLowerCase() !== code.toLowerCase() ? `${symbol} ${short}` : short
  }

  const theme = computed(() => t(`settings.theme.${settings.theme}`))
  const language = computed(() => t(`settings.locale.${settings.locale}`))
  const baseCurrency = computed(() => currencyLabel(settings.baseCurrency))
  const categoryCount = computed(() => {
    const count = categories.data.value?.length
    return count === undefined ? '' : plural('settingsScreen.categoriesCount', count)
  })
  const notifications = computed(() => {
    if (!settings.vault) return ''
    const all = fullConfig(settings.vault.notifications.categories)
    return t('settingsScreen.notificationsOn', { on: all.filter((entry) => entry.enabled).length, all: all.length })
  })
  const level = computed(() => {
    const value = security.data.value?.level
    return value ? t(`settingsScreen.level.${value}`) : ''
  })
  const backup = computed(() => {
    if (!backups.data.value) return ''
    const last = lastBackup(backups.data.value)
    return last ? backupWhen(last.modified_at, locale.value) : t('settingsScreen.backupsNone')
  })
  /** «3 устройства»: this one and the paired ones; sync off says so. */
  const devices = computed(() => {
    if (syncStatus.data.value && !syncStatus.data.value.enabled) return t('settingsScreen.syncOff')
    return plural('settingsScreen.devices', peers.value.length + 1)
  })
  const version = computed(() => update.data.value?.current_version ?? '')

  return { theme, language, baseCurrency, currencyLabel, categoryCount, notifications, level, backup, devices, version }
}
