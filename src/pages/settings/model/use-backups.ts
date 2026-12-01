// check-ui-ignore invalidate-all: a restore replaces the whole document, so any screen's data may have changed
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { pluralForm } from '@/shared/lib/format'

import { backupWhen, formatSize, lastBackup, newestFirst, totalSize } from '../lib/backups'
import { BACKUPS_KEY } from './use-settings-summary'

/** «Резервные копии» (boards 395663, 396344): the copies of the open vault, one more now, one put back, the mirror. */
export function useBackups() {
  const { t, locale } = useI18n()
  const queryClient = useQueryClient()
  const backups = useQuery({
    queryKey: BACKUPS_KEY,
    queryFn: () => call<VaultBackup[]>('list_vault_backups'),
    placeholderData: keepPreviousData,
  })
  const link = useQuery({
    queryKey: ['vault-link'],
    queryFn: () => call<VaultLinkStatus>('vault_link_status'),
    placeholderData: keepPreviousData,
  })

  const create = useMutation({
    mutationFn: () => call<VaultBackup>('create_vault_backup'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: BACKUPS_KEY }),
    meta: { success: 'vaultBackups.created', error: 'vaultBackups.createFailed' },
  })
  const restore = useMutation({
    mutationFn: (name: string) =>
      call<VaultBackup>('restore_vault_backup', { input: { name } satisfies RestoreVaultBackupInput }),
    // The whole document was replaced: nothing on screen can be trusted to be current.
    onSettled: () => queryClient.invalidateQueries(),
    meta: {
      success: (data) => ({
        text: t('vaultBackups.restored'),
        description: t('vaultBackups.restoredHint', { name: (data as VaultBackup).name }),
      }),
      error: 'vaultBackups.restoreFailed',
    },
  })

  const list = computed(() => newestFirst(backups.data.value ?? []))
  const last = computed(() => lastBackup(list.value))
  const when = (iso: string) => backupWhen(iso, locale.value)
  const size = (bytes: number) => formatSize(bytes, locale.value)
  /** «12 копий · 86 МБ · на этом устройстве». */
  const summary = computed(() => {
    const count = list.value.length
    return t('settingsScreen.backups.summary', {
      count: t(`settingsScreen.backups.count.${pluralForm(count, locale.value)}`, { count }),
      size: size(totalSize(list.value)),
    })
  })
  const external = computed(() => {
    const status = link.data.value
    if (!status?.linked) return t('settingsScreen.backups.externalOff')
    return t('settingsScreen.backups.externalOn', { name: status.display_name ?? '' })
  })

  return { backups, link, list, last, when, size, summary, external, create, restore }
}
