import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** One meter in one month (`utility_month_meter`): the sheet and the operation card read the same data. */
export function useMonthMeter(itemId: () => string, period: () => string, enabled: () => boolean) {
  const query = useQuery({
    queryKey: computed(() => ['utility-month-meter', itemId(), period()]),
    queryFn: () => call<UtilityMonthMeter>('utility_month_meter', { itemId: itemId(), period: period() }),
    enabled: computed(enabled),
    placeholderData: keepPreviousData,
  })
  /** The kept answer of another month is not this month's. */
  return computed(() => {
    const data = query.data.value
    return data && data.item_id === itemId() && data.period === period() ? data : undefined
  })
}
