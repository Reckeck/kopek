import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { pluralForm } from '@/shared/lib/format'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

/** Every query an operation can show up in. */
const STALE_KEYS: ReadonlyArray<readonly string[]> = [
  ...LEDGER_KEYS,
  ...PLANNING_KEYS,
  ['contacts', 'balances'],
  ['entity-card'],
]

export interface BulkCategory {
  ids: string[]
  category: string
  /** For the toast: `Category «Taxi» set on 3 operations`. */
  name: string
}

export interface BulkMove {
  ids: string[]
  storeId: string
  name: string
  /** Picked operations left where they are: transfers, exchanges, reconciles. */
  skipped?: number
}

/**
 * What the picked operations can be changed with (boards 372546, 373452, 372710): no «Are you sure?»,
 * each change comes back with «Отменить» in its toast.
 */
export function useTransactionBulk(onDone: () => void) {
  const { t, locale } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of STALE_KEYS) void queryClient.invalidateQueries({ queryKey })
    onDone()
  }
  const counted = (key: string, count: number, values: Record<string, unknown> = {}) =>
    t(`${key}.${pluralForm(count, locale.value)}`, { count, ...values })

  const remove = useMutation({
    mutationFn: (ids: string[]) => call<DeletedTransaction[]>('delete_transactions', { ids }),
    onSuccess: refresh,
    meta: {
      error: 'bulk.deleteFailed',
      success: (_data, ids) => counted('bulk.deleted', (ids as string[]).length),
      undo: (data) => call('restore_transactions', { items: data as DeletedTransaction[] }),
    },
  })

  const categorize = useMutation({
    mutationFn: (change: BulkCategory) =>
      call<TxCategories[]>('set_transaction_categories', {
        changes: change.ids.map((id) => ({ id, categories: [change.category] })),
      }),
    onSuccess: refresh,
    meta: {
      error: 'bulk.categoryFailed',
      success: (_data, change) =>
        counted('bulk.categorized', (change as BulkCategory).ids.length, { name: (change as BulkCategory).name }),
      undo: (data) => call('set_transaction_categories', { changes: data as TxCategories[] }),
    },
  })

  const move = useMutation({
    mutationFn: (change: BulkMove) =>
      call<TxStore[]>('move_transactions', { changes: change.ids.map((id) => ({ id, store_id: change.storeId })) }),
    onSuccess: refresh,
    meta: {
      error: 'bulk.moveFailed',
      success: (_data, change) => {
        const { ids, name, skipped = 0 } = change as BulkMove
        const moved = counted('bulk.moved', ids.length, { name })
        return skipped ? `${moved} · ${counted('bulk.movedSkipped', skipped)}` : moved
      },
      undo: (data) => call('move_transactions', { changes: data as TxStore[] }),
    },
  })

  /** «Связать как обмен»: one chain of the picked operations; «Отменить» takes each of them out of it. */
  const link = useMutation({
    mutationFn: (ids: string[]) => call<string>('link_transactions', { input: { ids, flow_id: null } }),
    onSuccess: refresh,
    meta: {
      error: 'bulk.linkFailed',
      success: (_data, ids) => counted('bulk.linked', (ids as string[]).length),
      undo: async (_data, ids) => {
        for (const id of ids as string[]) await call('unlink_transaction', { id })
      },
    },
  })

  /** «Изменить дату»: the picked operations to one day, each at its own time; «Отменить» puts the old moments back. */
  const redate = useMutation({
    mutationFn: (changes: TxDate[]) => call<TxDate[]>('set_transaction_dates', { changes }),
    onSuccess: refresh,
    meta: {
      error: 'bulk.dateFailed',
      success: (_data, changes) => counted('bulk.redated', (changes as TxDate[]).length),
      undo: (data) => call('set_transaction_dates', { changes: data as TxDate[] }),
    },
  })

  /** «Экспорт»: the picked operations as CSV through the save dialog; a closed dialog says nothing. */
  const exportCsv = useMutation({
    mutationFn: (ids: string[]) => call<string | null>('export_selected_csv', { ids }),
    meta: {
      error: 'bulk.exportFailed',
      success: (saved) => (saved ? { text: t('bulk.exported'), description: String(saved) } : ''),
    },
  })

  return { remove, categorize, move, link, redate, exportCsv }
}
