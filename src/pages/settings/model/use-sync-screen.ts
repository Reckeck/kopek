import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useIntervalFn } from '@vueuse/core'

import { useSyncActions, useSyncAgo, useSyncJournal, useSyncPeers, useSyncStatus } from '@/features/vault-sync'
import { useSecurityState } from '@/shared/api/security-state'

import { latestSync } from '../lib/sync'

const LEVEL_NUMBER: Record<SecurityLevel, number> = { ledger: 1, pin: 2, crypto: 3 }

/**
 * «Синхронизация» (boards 395987, 1072295): the state line, the level warning, this device and the paired ones,
 * background sync and the latest line of the history.
 */
export function useSyncScreen() {
  const { t } = useI18n()
  const { status, offers } = useSyncStatus()
  const { list: peers } = useSyncPeers()
  const { journal: journalQuery, rows: journal } = useSyncJournal()
  const actions = useSyncActions()
  const ago = useSyncAgo()
  const security = useSecurityState()
  const now = ref(Date.now())
  useIntervalFn(() => (now.value = Date.now()), 30_000)

  const enabled = computed(() => status.data.value?.enabled ?? false)
  const level = computed(() => security.data.value?.level ?? null)
  const last = computed(() => latestSync(journalQuery.data.value ?? []))
  const stateLine = computed(() => {
    if (!enabled.value) return t('settingsScreen.sync.off')
    return last.value
      ? t('settingsScreen.sync.allSynced', { when: ago(last.value, now.value) })
      : t('settingsScreen.sync.never')
  })
  const needsRaise = computed(() => level.value !== null && level.value !== 'crypto')

  const devices = computed(() => [
    {
      id: 'self',
      name: status.data.value?.device_name || t('settingsScreen.sync.thisDevice'),
      hint: [
        t('settingsScreen.sync.thisDevice'),
        level.value ? t('settingsScreen.sync.level', { level: LEVEL_NUMBER[level.value] }) : '',
      ]
        .filter(Boolean)
        .join(' · '),
    },
    ...peers.value.map((peer) => ({
      id: peer.device_id,
      name: peer.name,
      hint: peer.paused
        ? t('settingsScreen.sync.paused')
        : peer.online
          ? t('settingsScreen.sync.online')
          : peer.last_synced_at
            ? t('settingsScreen.sync.offlineSince', { when: ago(peer.last_synced_at, now.value) })
            : t('settingsScreen.sync.offline'),
    })),
  ])

  const history = computed(() => {
    const [first] = journal.value
    if (!first) return t('settingsScreen.sync.historyEmpty')
    return t('settingsScreen.sync.historyLast', { when: ago(first.at, now.value), what: first.what })
  })

  return { status, offers, enabled, stateLine, needsRaise, devices, history, journal, actions, last, now, ago }
}
