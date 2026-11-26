import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  Download,
  Layers,
  Link,
  Lock,
  LogOut,
  Repeat,
  Settings,
  SlidersHorizontal,
  Smartphone,
  TriangleAlert,
} from 'lucide-vue-next'
import type { Component } from 'vue'

import { useVaultDelete } from '@/features/vault-delete'
import { useVaultForget } from '@/features/vault-forget'
import { useSyncIndicator } from '@/features/vault-sync'
import { notify } from '@/shared/lib/notify'
import { settingsQuery } from '@/shared/lib/settings-link'
import { useVaultStore } from '@/shared/store/vault'

import { type VaultActionId, vaultActionIds } from './vault-actions'

export interface ProfileEntry {
  id: string
  icon: Component
  label: string
  hint?: string
  /** The row leads somewhere further (a chevron at its end); an action in place has none. */
  leads?: boolean
  run: () => void
}

/** The main list, or the vault's own actions (a tap on the vault's name, board 1040680). */
export type ProfileView = 'main' | 'vault'

/**
 * The profile menu's model (boards 961270 / 432122): Settings, Categories and rules, Recurring and
 * automations, Sync and devices, Tools and Lock. A tap on the vault's name turns it to the vault's
 * actions (board 1040680): lock, switch, save a copy, send to another device, forget. Delete is
 * not offered: the backend refuses to erase the open vault (it is erased from the unlock screen).
 */
export function useProfileMenu() {
  const { t } = useI18n()
  const router = useRouter()
  const vault = useVaultStore()
  const { forget } = useVaultForget()
  const { saveCopy } = useVaultDelete()

  const open = ref(false)
  const view = ref<ProfileView>('main')
  const sync = useSyncIndicator()
  /** The profile button's dot: sync in trouble. */
  const attention = computed(() => sync.enabled.value && sync.unreliable.value)

  // Every opening starts on the main list; the history is read then: the row of the open vault gives forget and copy.
  watch(open, (isOpen) => {
    if (!isOpen) return
    view.value = 'main'
    if (!vault.sandbox) void vault.loadRecents().catch((err: unknown) => notify.error(err))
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
  const toSettings = (tab: string) =>
    close(() => void router.push({ query: settingsQuery(router.currentRoute.value.query, tab) }))
  const lockEntry = computed<ProfileEntry>(() => ({
    id: 'lock',
    icon: Lock,
    label: t('auth.lock'),
    run: () => close(() => void vault.lock()),
  }))

  const entries = computed<ProfileEntry[]>(() => [
    {
      id: 'settings',
      icon: Settings,
      label: t('settingsShell.title'),
      hint: t('profile.settingsHint'),
      leads: true,
      run: () => toSettings('list'),
    },
    {
      id: 'rules',
      icon: SlidersHorizontal,
      label: t('profile.rules'),
      hint: t('profile.rulesHint'),
      leads: true,
      run: () => toSettings('accounting'),
    },
    {
      id: 'automations',
      icon: Repeat,
      label: t('profile.automations'),
      hint: t('profile.automationsHint'),
      leads: true,
      run: () => close(() => void router.push({ name: 'automations' })),
    },
    {
      id: 'sync',
      icon: attention.value ? TriangleAlert : Link,
      label: t('profile.sync'),
      hint: sync.label.value,
      leads: true,
      run: () => toSettings('sync'),
    },
    {
      id: 'tools',
      icon: Layers,
      label: t('profile.tools'),
      hint: t('profile.toolsHint'),
      leads: true,
      run: () => close(() => void router.push({ name: 'money-calculator' })),
    },
    ...(vault.encrypted ? [{ ...lockEntry.value, leads: true }] : []),
  ])

  const vaultActions = computed<Record<VaultActionId, ProfileEntry>>(() => ({
    lock: lockEntry.value,
    switch: {
      id: 'switch',
      icon: Layers,
      label: t('profile.switch'),
      hint: otherNames.value.length ? t('profile.switchRecent', { names: otherNames.value.join(', ') }) : undefined,
      leads: true,
      run: () => close(() => void vault.lock()),
    },
    saveCopy: {
      id: 'saveCopy',
      icon: Download,
      label: t('profile.saveCopy'),
      run: () => close(() => current.value && saveCopy.mutate(current.value.path)),
    },
    transfer: {
      id: 'transfer',
      icon: Smartphone,
      label: t('profile.transfer'),
      leads: true,
      run: () => toSettings('sync'),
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

  return { open, view, attention, current, vaultName, entries, vaultEntries }
}
