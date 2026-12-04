import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQueries } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { lastMonths, monthStatus } from '../lib/month-calc'

/**
 * The bills of the last six months up to `last` (`YYYY-MM`) of one home, each with its state: the chips of the month
 * sheet and the strip on the home's page read the same queries.
 */
export function useMonthBills(
  propertyId: MaybeRefOrGetter<string>,
  last: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const months = computed(() => lastMonths(toValue(last)))
  const bills = useQueries({
    queries: computed(() =>
      months.value.map((month) => ({
        queryKey: ['utility-bill', toValue(propertyId), month],
        queryFn: () => call<UtilityBill>('get_utility_bill', { propertyId: toValue(propertyId), period: month }),
        enabled: toValue(enabled) && Boolean(toValue(propertyId)),
        placeholderData: keepPreviousData,
      })),
    ),
  })
  const billOf = (month: string) => bills.value[months.value.indexOf(month)]?.data
  const statuses = computed(() => months.value.map((month) => ({ month, status: monthStatus(billOf(month)) })))
  return { months, billOf, statuses }
}
