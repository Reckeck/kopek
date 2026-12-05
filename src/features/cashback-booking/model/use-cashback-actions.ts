import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { invalidateVaultData } from '@/shared/lib/vault-data'

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    void invalidateVaultData(queryClient)
  }
}

/** What «Пришло» of a cashback sends: the sum and asset that really arrived. */
export interface ArrivedCashback {
  item: ExpectedView
  amount: string
  asset: AssetRef
}

/**
 * The answers of a purchase's cashback on its card: book one, mark an awaited one arrived with what really came (its own
 * sum and asset), unlink an arrived one. Each reports its outcome and can be undone (rule 15).
 */
export function useCashbackActions() {
  const refresh = useRefresh()
  const book = useMutation({
    mutationFn: (input: { purchaseId: string; booking: CashbackBooking }) =>
      call<CashbackBooked>('book_cashback', { input: { purchase_id: input.purchaseId, booking: input.booking } }),
    onSettled: refresh,
    meta: {
      success: 'cashbackActions.booked',
      error: 'cashbackActions.failed',
      undo: (data: unknown) => call('undo_cashback_booking', { booked: data as CashbackBooked }),
    },
  })
  const arrive = useMutation({
    mutationFn: (input: ArrivedCashback) =>
      call<SettledExpected>('settle_expected', {
        input: { id: input.item.id, categories: [], amount: input.amount, asset: input.asset },
      }),
    onSettled: refresh,
    meta: {
      success: 'cashbackActions.arrived',
      error: 'cashbackActions.failed',
      undo: (data: unknown) => call('unsettle_expected', { settled: data as SettledExpected }),
    },
  })
  const unlink = useMutation({
    mutationFn: (txId: string) => call<Transaction>('unlink_cashback', { txId }),
    onSettled: refresh,
    meta: {
      success: 'cashbackActions.unlinked',
      error: 'cashbackActions.failed',
    },
  })
  return { book, arrive, unlink }
}
