import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

export const PURCHASE_CASHBACK_KEY = ['purchase-cashback'] as const

/** The cashback of the purchases asked for, one call for a whole page (`get_purchase_cashback`). */
export function usePurchaseCashback(ids: MaybeRefOrGetter<string[]>) {
  return useQuery({
    queryKey: computed(() => [...PURCHASE_CASHBACK_KEY, toValue(ids)]),
    queryFn: () => call<PurchaseCashbackView[]>('get_purchase_cashback', { txIds: toValue(ids) }),
    enabled: computed(() => toValue(ids).length > 0),
    placeholderData: keepPreviousData,
  })
}
