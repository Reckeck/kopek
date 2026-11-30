import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { EXPECTED_KEY } from '@/entities/expected'
import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

/** «Сдвинуть» moves the window by a week. */
export const SHIFT_DAYS = 7

function shifted(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  const moved = new Date(year, month - 1, date + days)
  return `${moved.getFullYear()}-${String(moved.getMonth() + 1).padStart(2, '0')}-${String(moved.getDate()).padStart(2, '0')}`
}

/** The item as `update_expected` takes it, its window moved by `days`. */
export function inputOf(item: ExpectedItem, days = 0): ExpectedInput {
  return {
    kind: item.kind,
    ...(item.from ? { from: item.from } : {}),
    to_store_id: item.to_store_id,
    asset: item.asset,
    amount: item.amount,
    earliest: shifted(item.earliest, days),
    latest: shifted(item.latest, days),
    note: item.note,
  }
}

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    for (const queryKey of [EXPECTED_KEY, ...PLANNING_KEYS, ...LEDGER_KEYS])
      void queryClient.invalidateQueries({ queryKey })
  }
}

/**
 * The answers of a planned or in-transit item (board «Planned and in transit»): «Пришло» books it or links an operation
 * already booked (`tx_id`, v34-q5), «Сдвинуть» moves its window, «Отменить» cancels it. Each can be undone.
 */
export function useExpectedActions() {
  const refresh = useRefresh()
  const settle = useMutation({
    mutationFn: (input: { item: ExpectedView; txId?: string }) =>
      call<SettledExpected>('settle_expected', {
        input: { id: input.item.id, categories: [], ...(input.txId ? { tx_id: input.txId } : {}) },
      }),
    onSettled: refresh,
    meta: {
      success: 'expectedActions.arrived',
      error: 'expectedActions.failed',
      undo: (data: unknown) => call('unsettle_expected', { settled: data as SettledExpected }),
    },
  })
  const shift = useMutation({
    mutationFn: (item: ExpectedView) =>
      call<ExpectedItem>('update_expected', { input: { id: item.id, item: inputOf(item, SHIFT_DAYS) } }),
    onSettled: refresh,
    meta: {
      success: 'expectedActions.shifted',
      error: 'expectedActions.failed',
      undo: (_data: unknown, item: unknown) =>
        call('update_expected', { input: { id: (item as ExpectedView).id, item: inputOf(item as ExpectedView) } }),
    },
  })
  const cancel = useMutation({
    mutationFn: (item: ExpectedView) =>
      call<ExpectedItem>('set_expected_state', { id: item.id, expectedState: 'cancelled' }),
    onSettled: refresh,
    meta: {
      success: 'expectedActions.cancelled',
      error: 'expectedActions.failed',
      // A cancelled item reopens as planned; one that was on its way goes back on its way.
      undo: async (_data: unknown, item: unknown) => {
        const before = item as ExpectedView
        await call('set_expected_state', { id: before.id, expectedState: 'planned' })
        if (before.state === 'in_transit')
          await call('set_expected_state', { id: before.id, expectedState: 'in_transit' })
      },
    },
  })
  return { settle, shift, cancel }
}
