import { type Ref, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useIntervalFn } from '@vueuse/core'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { useSyncAgo, useSyncPeers, useSyncStatus } from '@/features/vault-sync'
import { call } from '@/shared/api/ipc'
import { useSecurityState } from '@/shared/api/security-state'
import { dayAndTime } from '@/shared/lib/day-time'
import { pluralForm } from '@/shared/lib/format'

import { newestAt } from './vault-card'

/** The key «Резервные копии» reads the copies under: a copy made here shows there at once. */
const BACKUPS_KEY = ['vault-backups'] as const

/**
 * The vault card of the profile menu (owner, 27.11, Q18): the protection level with «Повысить ›» below level 3, the
 * last sync with the device count, the last backup with «Сохранить копию». The backups are read only while the menu
 * is open.
 */
export function useVaultCard(open: Ref<boolean>) {
  const { t, locale } = useI18n()
  const queryClient = useQueryClient()
  const security = useSecurityState()
  const { status } = useSyncStatus()
  const { list: peers } = useSyncPeers()
  const ago = useSyncAgo()
  const now = ref(Date.now())
  useIntervalFn(() => (now.value = Date.now()), 30_000)
  const backups = useQuery({
    queryKey: BACKUPS_KEY,
    queryFn: () => call<VaultBackup[]>('list_vault_backups'),
    enabled: open,
    placeholderData: keepPreviousData,
  })

  const levelId = computed(() => security.data.value?.level ?? null)
  const level = computed(() => (levelId.value ? t(`settingsScreen.level.${levelId.value}`) : ''))
  /** Below level 3 the card offers the move up (the raise flow of «Защита»). */
  const canRaise = computed(() => levelId.value !== null && levelId.value !== 'crypto')

  const sync = computed(() => {
    if (!status.data.value) return ''
    if (!status.data.value.enabled) return t('profile.card.syncOff')
    const last = newestAt(peers.value.map((peer) => peer.last_synced_at))
    const count = peers.value.length + 1
    const devices = t(`settingsScreen.devices.${pluralForm(count, locale.value)}`, { count })
    return t('profile.card.syncLine', { when: last ? ago(last, now.value) : t('profile.card.syncNever'), devices })
  })

  const backup = computed(() => {
    if (!backups.data.value) return ''
    const last = newestAt(backups.data.value.map((item) => item.modified_at))
    return last ? dayAndTime(new Date(last), locale.value, new Date(now.value)) : t('profile.card.backupNone')
  })
  const backupNow = useMutation({
    mutationFn: () => call<VaultBackup>('create_vault_backup'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: BACKUPS_KEY }),
    meta: { success: 'vaultBackups.created', error: 'vaultBackups.createFailed' },
  })

  return { level, canRaise, sync, backup, backupNow }
}
