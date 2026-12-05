import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { openEntity } from '@/shared/lib/entity-link'
import { formatDayMonth } from '@/shared/lib/format'

import { bookedRunIds, bookedTxIds } from '../lib/book-skipped'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** The repeats, for their amount mode: one whose amount differs asks it first (the confirm dialog's key). */
export function useVaries() {
  const automations = useQuery({ queryKey: ['automations'], queryFn: () => call<Automation[]>('list_automations') })
  return (entry: JournalEntry | null) =>
    entry?.kind === 'repeat' &&
    automations.data.value?.find((item) => item.id === entry.source_id)?.amount_mode === 'varies'
}

/**
 * «Записать» (Q123): books the skipped run's planned day now, without asking again; the toast says the day and offers
 * «Открыть» and «Отменить» (the operation goes, the run reads «пропущено» again).
 */
export function useBookSkipped() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  function refresh() {
    void invalidateVaultData(queryClient)
  }
  return useMutation({
    mutationFn: (input: BookSkippedRunInput & { day: string }) =>
      call<RunReport[]>('book_skipped_run', { input: { run_id: input.run_id, amount: input.amount } }),
    onSuccess: refresh,
    meta: {
      success: (_data, variables) => ({
        text: t('bookSkipped.done', { date: formatDayMonth((variables as { day: string }).day) }),
      }),
      error: 'bookSkipped.failed',
      undo: (data) => call<null>('undo_backdated_runs', { runIds: bookedRunIds(data as RunReport[]) }).then(refresh),
      action: (data) => ({
        label: t('bookSkipped.open'),
        onClick: () => {
          const [id] = bookedTxIds(data as RunReport[])
          if (id) openEntity({ kind: 'tx', id })
        },
      }),
    },
  })
}
