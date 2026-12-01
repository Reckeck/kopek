import { keepPreviousData, type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'

/** A property's value story (`property_valuations`), the same cache as its «Объект» card. */
export const usePropertyValues = (storeId: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: computed(() => ['store', toValue(storeId), 'property-values']),
    queryFn: () => call<PropertyValue[]>('property_valuations', { storeId: toValue(storeId) }),
    placeholderData: keepPreviousData,
  })

/** A new value moves the capital: the wallet, the tree and the history read it. */
function refresh(queryClient: QueryClient) {
  for (const queryKey of [['store'], ['stores'], ['capital'], ['net-worth'], ...LEDGER_KEYS])
    void queryClient.invalidateQueries({ queryKey })
}

export interface RevalueDraft {
  input: ValuationInput
  /** The rule to set when «Расти с инфляцией» changed; `undefined` leaves the rule alone. */
  rule?: RevalueRule | null
  /** The rule before, for «Отменить». */
  previousRule: RevalueRule | null
}

/**
 * «Сохранить оценку» (board «Revalue»): a dated valuation (one on the same day replaces it) and, when switched,
 * the inflation rule. «Отменить» removes the valuation and puts the rule back. It is not income: no operation is made.
 */
export function useRevalue() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (draft: RevalueDraft) => {
      const saved = await call<Valuation>('property_valuation_add', { input: draft.input })
      if (draft.rule !== undefined)
        await call('property_set_revalue', { storeId: draft.input.store_id, rule: draft.rule })
      return { saved, draft }
    },
    onSettled: () => refresh(queryClient),
    meta: {
      error: 'revalue.failed',
      success: 'revalue.saved',
      undo: async (data: unknown) => {
        const { saved, draft } = data as { saved: Valuation; draft: RevalueDraft }
        await call('property_valuation_delete', { id: saved.id })
        if (draft.rule !== undefined)
          await call('property_set_revalue', { storeId: draft.input.store_id, rule: draft.previousRule })
        refresh(queryClient)
      },
    },
  })
}
