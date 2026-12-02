import { computed, ref, watch } from 'vue'
import { type RouteLocationRaw, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  Archive,
  CircleHelp,
  Bell,
  CalendarClock,
  FolderOpen,
  Layers,
  Link,
  Lock,
  LogOut,
  Repeat,
  Settings,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-vue-next'
import type { Component } from 'vue'

import { useFavoriteCurrencies } from '@/entities/currency'
import { useVaultForget } from '@/features/vault-forget'
import { useSyncIndicator } from '@/features/vault-sync'
import { notify } from '@/shared/lib/notify'
import { openTools } from '@/shared/lib/tools'
import { useIsPhone } from '@/shared/lib/phone'
import { useVaultStore } from '@/shared/store/vault'
import { useUnreadNotices } from '@/widgets/notification-list'

import { type MenuRowId, menuRowIds, vaultTitle } from './menu-rows'
import { useHelp } from '../../model/use-help'
import { useVaultFacts } from './use-vault-facts'

export interface ProfileEntry {
  id: MenuRowId
  icon: Component
  label: string
  hint?: string
  /** The row leads somewhere further (a chevron at its end); an action in place has none. */
  leads?: boolean
  /** How many things wait in the row (unread notifications): a count at its end. */
  badge?: number
  /** The row's action in place is running (a spinner at its end). */
  busy?: boolean
  run: () => void
}

/**
 * The profile menu's model (boards 961270 / 432122; owner 27.11 Q18, 29.11 Q70): one list of rows in one style — the
 * places first (settings, regular, sync and devices, a backup in place, tools, help), then the vault's own
 * actions (raise the protection, switch, forget, lock). A desktop leaves «Настройки» and «Заблокировать» to its
 * sidebar. The title is the vault's name, the subtitle its protection level.
 */
export function useProfileMenu() {
  const { t } = useI18n()
  const router = useRouter()
  const vault = useVaultStore()
  const phone = useIsPhone()
  const favorites = useFavoriteCurrencies()
  const { forget } = useVaultForget()
  const help = useHelp()

  const open = ref(false)
  const notificationsOpen = ref(false)
  const { unread } = useUnreadNotices()
  const sync = useSyncIndicator()
  const facts = useVaultFacts(open)
  /** The profile button's dot: sync in trouble. */
  const attention = computed(() => sync.enabled.value && sync.unreliable.value)

  // The history is read on every opening: the row of the open vault gives forget and the recent names.
  watch(open, (isOpen) => {
    if (isOpen && !vault.sandbox) void vault.loadRecents().catch((err: unknown) => notify.error(err))
  })

  const current = computed(() => vault.recents.find((recent: RecentVault) => recent.path === vault.status?.path))
  const vaultName = computed(() => {
    if (vault.sandbox) return t('sandbox.sidebar')
    return vaultTitle(current.value?.display_name || vault.status?.path || '') || t('sidebar.vault')
  })
  /** The subtitle under the name: the protection level (the sandbox has none of its own). */
  const vaultLevel = computed(() => (vault.sandbox ? '' : facts.level.value))
  /** «недавние: Семья, Работа»: the other vaults of the history, by name. */
  const otherNames = computed(() =>
    vault.recents
      .filter((recent: RecentVault) => recent.path !== vault.status?.path)
      .slice(0, 2)
      .map((recent: RecentVault) => vaultTitle(recent.display_name || recent.path))
      .filter(Boolean),
  )

  function close(run: () => void) {
    open.value = false
    run()
  }
  const go = (to: RouteLocationRaw) => close(() => void router.push(to))
  const rates = computed(() => favorites.codes.value.map((code) => code.toUpperCase()).join(', '))
  function backUp() {
    if (!facts.backupNow.isPending.value) facts.backupNow.mutate()
  }

  const rows = computed<Record<MenuRowId, ProfileEntry>>(() => ({
    settings: {
      id: 'settings',
      icon: Settings,
      label: t('settingsShell.title'),
      hint: t('profile.settingsHint'),
      leads: true,
      run: () => go({ name: 'settings' }),
    },
    automations: {
      id: 'automations',
      icon: Repeat,
      label: t('nav.automations'),
      hint: t('automationsManager.profileHint'),
      leads: true,
      run: () => go({ name: 'automations' }),
    },
    // «Запланировано» (v34-q9): planned and in-transit money, from the top bar on a phone too.
    planned: {
      id: 'planned',
      icon: CalendarClock,
      label: t('planned.titleShort'),
      hint: t('planned.profileHint'),
      leads: true,
      run: () => go({ name: 'planned' }),
    },
    // «Уведомления» (docs/ui-overlays.md, layer 8): the journal opens in place, the count of unread ones is at the end.
    notifications: {
      id: 'notifications',
      icon: Bell,
      label: t('notices.title'),
      hint: t('profile.notificationsHint'),
      badge: unread.value || undefined,
      run: () => close(() => (notificationsOpen.value = true)),
    },
    // The sync section of «Настройки» (alone on a phone, Q33): the devices and «Добавить устройство» live there.
    sync: {
      id: 'sync',
      icon: attention.value ? TriangleAlert : Link,
      label: t('profile.sync'),
      hint: attention.value ? sync.label.value : facts.sync.value || sync.label.value,
      leads: true,
      run: () => go({ name: 'settings', query: { section: 'sync' } }),
    },
    backup: {
      id: 'backup',
      icon: Archive,
      label: t('profile.menu.backup'),
      hint: facts.backup.value || undefined,
      busy: facts.backupNow.isPending.value,
      run: backUp,
    },
    tools: {
      id: 'tools',
      icon: Layers,
      label: t('profile.tools'),
      hint: rates.value ? t('profile.toolsHintRates', { rates: rates.value }) : t('profile.toolsHintNow'),
      leads: true,
      run: () => close(openTools),
    },
    // «Помощь и обучение» (owner, 2026-12-02): the help dialog — the page's tour, the lessons, «Что нового», the keys.
    help: {
      id: 'help',
      icon: CircleHelp,
      label: t('profile.help'),
      hint: t('profile.helpHint'),
      run: () => close(help.show),
    },
    raise: {
      id: 'raise',
      icon: ShieldCheck,
      label: t('profile.menu.raise'),
      hint: facts.nextLevelLabel.value ? t('profile.menu.raiseHint', { level: facts.nextLevelLabel.value }) : undefined,
      leads: true,
      run: () => go({ name: 'settings', query: { section: 'security', raise: '1' } }),
    },
    switch: {
      id: 'switch',
      icon: FolderOpen,
      label: t('profile.switch'),
      hint: otherNames.value.length ? t('profile.switchRecent', { names: otherNames.value.join(', ') }) : undefined,
      leads: true,
      run: () => close(() => void vault.lock()),
    },
    forget: {
      id: 'forget',
      icon: LogOut,
      label: t('profile.forget'),
      hint: t('profile.forgetHint'),
      run: () => close(() => current.value && forget.mutate({ path: current.value.path, name: vaultName.value })),
    },
    lock: { id: 'lock', icon: Lock, label: t('auth.lock'), leads: true, run: () => close(() => void vault.lock()) },
  }))

  const entries = computed<ProfileEntry[]>(() =>
    menuRowIds({
      phone: phone.value,
      sandbox: vault.sandbox,
      encrypted: vault.encrypted,
      inHistory: current.value !== undefined,
      canRaise: facts.canRaise.value,
    }).map((id) => rows.value[id]),
  )

  return { open, notificationsOpen, unread, attention, vaultName, vaultLevel, entries }
}
