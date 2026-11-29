import { computed, type Ref } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

/** Q110: an answer to «проценты верно?» — the sum the operation gets and whether it is checked; `before` undoes it. */
export interface InterestCheckAnswer {
  storeId: string
  amount: string
  confirmed: boolean
  /** The operation's sum before the answer. */
  before: string
}

const checkInterest = (storeId: string, amount: string, confirmed: boolean) =>
  call<Store>('check_interest', { input: { store_id: storeId, amount, confirmed } })

/** `check_interest`: «Верно» keeps the sum, «Исправить» puts in the bank's; undo brings the question back. */
export function useInterestCheck(onDone?: () => void) {
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of [...PLANNING_KEYS, ...LEDGER_KEYS, ['deposit-report']])
      void queryClient.invalidateQueries({ queryKey })
  }
  return useMutation({
    mutationFn: ({ storeId, amount, confirmed }: InterestCheckAnswer) => checkInterest(storeId, amount, confirmed),
    onSuccess: () => {
      refresh()
      onDone?.()
    },
    meta: {
      success: 'interestCheck.saved',
      error: 'interestCheck.failed',
      undo: async (_data, variables) => {
        const { storeId, before } = variables as InterestCheckAnswer
        await checkInterest(storeId, before, false)
        refresh()
      },
    },
  })
}

/** The account's report (the same query as its «Проценты» card): the last interest booked and its currency. */
export function useLastInterest(storeId: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['deposit-report', storeId.value]),
    queryFn: () => call<DepositReport>('get_deposit_report', { storeId: storeId.value }),
    placeholderData: keepPreviousData,
  })
}
