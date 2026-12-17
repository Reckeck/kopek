import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { currentPeriodOf, defaultBillPeriod, previousPeriodOf } from '@/shared/lib/utility-period'

/**
 * The months a home's bill is read on: `last` is the current month (the last chip), `month` the one that opens by
 * default — the month before while it still has a line to pay, else the current one. The month before shares its
 * query with the chips.
 */
export function useDefaultBillMonth(propertyId: MaybeRefOrGetter<string>) {
  const today = new Date()
  const last = currentPeriodOf(today)
  const previous = previousPeriodOf(today)
  const bill = useQuery({
    queryKey: computed(() => ['utility-bill', toValue(propertyId), previous]),
    queryFn: () => call<UtilityBill>('get_utility_bill', { propertyId: toValue(propertyId), period: previous }),
    enabled: computed(() => Boolean(toValue(propertyId))),
    placeholderData: keepPreviousData,
  })
  const month = computed(() => defaultBillPeriod(today, bill.data.value))
  return { last, month }
}
