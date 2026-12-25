import { type Ref, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useIntervalFn } from '@vueuse/core'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { useSyncAgo, useSyncPeers, useSyncStatus } from '@/features/vault-sync'
import { call } from '@/shared/api/ipc'
import { useSecurityState } from '@/shared/api/security-state'
import { dayAndTime } from '@/shared/lib/day-time'

import { newestAt, nextLevel } from './menu-rows'

/** The key «Резервные копии» reads the copies under: a copy made here shows there at once. */
const BACKUPS_KEY = ['vault-backups'] as const

/**
 * The open vault's live facts for the profile menu (Q18, Q70): the protection level (the menu's subtitle) and the
 * level one step up, the last sync, the last backup and «save a copy now». The backups are read
 * only while the menu is open. An empty string: not known yet.
 */
export function useVaultFacts(open: Ref<boolean>) {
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
  const raiseTo = computed(() => (levelId.value ? nextLevel(levelId.value) : null))
  const nextLevelLabel = computed(() => (raiseTo.value ? t(`settingsScreen.level.${raiseTo.value}`) : ''))

  const sync = computed(() => {
    if (!status.data.value) return ''
    if (!status.data.value.enabled) return t('profile.menu.syncOff')
    const last = newestAt(peers.value.map((peer) => peer.last_synced_at))
    if (!last) return t('profile.menu.syncNever')
    return t('profile.menu.syncLast', { when: ago(last, now.value) })
  })

  const backup = computed(() => {
    if (!backups.data.value) return ''
    const last = newestAt(backups.data.value.map((item) => item.modified_at))
    if (!last) return t('profile.menu.backupNone')
    return t('profile.menu.backupLast', { when: dayAndTime(new Date(last), locale.value, new Date(now.value)) })
  })
  const backupNow = useMutation({
    mutationFn: () => call<VaultBackup>('create_vault_backup'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: BACKUPS_KEY }),
    meta: {
      success: (data) => {
        const copy = data as VaultBackup
        const when = dayAndTime(new Date(copy.modified_at), locale.value, new Date())
        return {
          text: t('vaultBackups.created'),
          description: t('vaultBackups.createdDetail', { when, name: copy.name }),
        }
      },
      error: 'vaultBackups.createFailed',
    },
  })

  return { level, canRaise: computed(() => raiseTo.value !== null), nextLevelLabel, sync, backup, backupNow }
}
