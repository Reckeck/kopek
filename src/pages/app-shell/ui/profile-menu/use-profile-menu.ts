import { computed, ref, watch } from 'vue'
import { type RouteLocationRaw, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  Layers,
  Link,
  Lock,
  LogOut,
  Repeat,
  Settings,
  SlidersHorizontal,
  Smartphone,
  TriangleAlert,
  Wrench,
} from 'lucide-vue-next'
import type { Component } from 'vue'

import { useFavoriteCurrencies } from '@/entities/currency'
import { useVaultForget } from '@/features/vault-forget'
import { useSyncIndicator } from '@/features/vault-sync'
import { notify } from '@/shared/lib/notify'
import { useIsPhone } from '@/shared/lib/phone'
import { useVaultStore } from '@/shared/store/vault'

import { type VaultActionId, vaultActionIds } from './vault-actions'
import { navRowIds } from './vault-card'

export interface ProfileEntry {
  id: string
  icon: Component
  label: string
  hint?: string
  /** The row leads somewhere further (a chevron at its end); an action in place has none. */
  leads?: boolean
  run: () => void
}

const NAV_IDS = ['settings', 'rules', 'automations', 'sync', 'tools', 'lock'] as const
type NavId = (typeof NAV_IDS)[number]

/**
 * The profile menu's model (boards 961270 / 432122, vault actions 1040680; owner 27.11, Q18): the vault card's
 * actions — switch, send to another device, forget — then the navigation rows. A desktop leaves «Настройки» and
 * «Заблокировать» to its sidebar; a phone, which has no sidebar, lists them all. Every row leads to the new screens:
 * the settings page, «Категории и правила», «Регулярные», the sync section and «Инструменты».
 */
export function useProfileMenu() {
  const { t } = useI18n()
  const router = useRouter()
  const vault = useVaultStore()
  const phone = useIsPhone()
  const favorites = useFavoriteCurrencies()
  const { forget } = useVaultForget()

  const open = ref(false)
  const sync = useSyncIndicator()
  /** The profile button's dot: sync in trouble. */
  const attention = computed(() => sync.enabled.value && sync.unreliable.value)

  // The history is read on every opening: the row of the open vault gives forget and the recent names.
  watch(open, (isOpen) => {
    if (isOpen && !vault.sandbox) void vault.loadRecents().catch((err: unknown) => notify.error(err))
  })

  const current = computed(() => vault.recents.find((recent: RecentVault) => recent.path === vault.status?.path))
  const vaultName = computed(() => {
    if (vault.sandbox) return t('sandbox.sidebar')
    return current.value?.display_name || (vault.status?.path ?? '').split(/[\\/]/).pop() || t('app.title')
  })
  /** «недавние: Семейное, Песочница»: the other vaults of the history, by name. */
  const otherNames = computed(() =>
    vault.recents
      .filter((recent: RecentVault) => recent.path !== vault.status?.path)
      .slice(0, 2)
      .map((recent: RecentVault) => recent.display_name || recent.path.split(/[\\/]/).pop() || '')
      .filter(Boolean),
  )

  function close(run: () => void) {
    open.value = false
    run()
  }
  const go = (to: RouteLocationRaw) => close(() => void router.push(to))
  /** The sync settings: a screen of its own on a phone, the section of «Настройки» on a desktop. */
  const syncAt = (extra: Record<string, string> = {}): RouteLocationRaw =>
    phone.value ? { name: 'settings-sync', query: extra } : { name: 'settings', query: { section: 'sync', ...extra } }
  const rates = computed(() => favorites.codes.value.map((code) => code.toUpperCase()).join(', '))

  const nav = computed<Record<NavId, ProfileEntry>>(() => ({
    settings: {
      id: 'settings',
      icon: Settings,
      label: t('settingsShell.title'),
      hint: t('profile.settingsHint'),
      leads: true,
      run: () => go({ name: 'settings' }),
    },
    rules: {
      id: 'rules',
      icon: SlidersHorizontal,
      label: t('profile.rules'),
      hint: t('profile.rulesHint'),
      leads: true,
      run: () => go({ name: 'money-categories' }),
    },
    automations: {
      id: 'automations',
      icon: Repeat,
      label: t('profile.automations'),
      hint: t('profile.regularHint'),
      leads: true,
      run: () => go({ name: 'money-regular' }),
    },
    sync: {
      id: 'sync',
      icon: attention.value ? TriangleAlert : Link,
      label: t('profile.sync'),
      hint: sync.label.value,
      leads: true,
      run: () => go(syncAt()),
    },
    tools: {
      id: 'tools',
      icon: Wrench,
      label: t('profile.tools'),
      hint: rates.value ? t('profile.toolsHintRates', { rates: rates.value }) : t('profile.toolsHintNow'),
      leads: true,
      run: () => go({ name: 'tools' }),
    },
    lock: { id: 'lock', icon: Lock, label: t('auth.lock'), leads: true, run: () => close(() => void vault.lock()) },
  }))
  const entries = computed<ProfileEntry[]>(() =>
    navRowIds(NAV_IDS, phone.value)
      .filter((id) => id !== 'lock' || vault.encrypted)
      .map((id) => nav.value[id as NavId]),
  )

  const vaultActions = computed<Record<VaultActionId, ProfileEntry>>(() => ({
    switch: {
      id: 'switch',
      icon: Layers,
      label: t('profile.switch'),
      hint: otherNames.value.length ? t('profile.switchRecent', { names: otherNames.value.join(', ') }) : undefined,
      leads: true,
      run: () => close(() => void vault.lock()),
    },
    transfer: {
      id: 'transfer',
      icon: Smartphone,
      label: t('profile.transfer'),
      leads: true,
      run: () => go(syncAt({ add: '1' })),
    },
    forget: {
      id: 'forget',
      icon: LogOut,
      label: t('profile.forget'),
      hint: t('profile.forgetHint'),
      run: () => close(() => current.value && forget.mutate({ path: current.value.path, name: vaultName.value })),
    },
  }))
  const vaultEntries = computed<ProfileEntry[]>(() =>
    vault.sandbox ? [] : vaultActionIds(vault.encrypted, current.value).map((id) => vaultActions.value[id]),
  )
  /** «Повысить ›»: the raise flow of «Защита». */
  const raise = () => go({ name: 'settings-security', query: { raise: '1' } })

  return { open, attention, current, vaultName, entries, vaultEntries, raise, close }
}
