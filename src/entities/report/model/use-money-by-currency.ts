import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** Under `report`, so every ledger write makes it stale with the other reports; a new rate too (`PRICED_KEYS`). */
export const MONEY_BY_CURRENCY_KEY = ['report', 'money-by-currency'] as const

/** The money held now per currency (Q7, «По валютам»); `everydayOnly` reads only the everyday accounts. */
export function useMoneyByCurrency(everydayOnly: MaybeRefOrGetter<boolean>) {
  return useQuery({
    queryKey: computed(() => [...MONEY_BY_CURRENCY_KEY, toValue(everydayOnly)]),
    placeholderData: keepPreviousData,
    queryFn: () => call<MoneyByCurrency>('get_money_by_currency', { everydayOnly: toValue(everydayOnly) }),
  })
}
