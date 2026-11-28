import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { readRate } from '@/shared/lib/exchange-rate'

/**
 * The market rate of an exchange (Q81) from the app's price source: how much of `from` one `to` costs at the moment
 * `at` (RFC 3339 or a local `YYYY-MM-DDTHH:mm`; blank — now). `null` while unknown: offline, or a pair without prices.
 */
export function useMarketRate(from: () => string, to: () => string, at: () => string) {
  const moment = computed(() => {
    const raw = at()
    if (!raw) return null
    const parsed = new Date(raw)
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  })
  const enabled = computed(() => Boolean(from() && to() && from() !== to()))
  const query = useQuery({
    queryKey: computed(() => ['market-rate', from(), to(), moment.value]),
    queryFn: () =>
      call<ConvertedAmount>('convert_amount', { input: { from: to(), to: from(), amount: '1', at: moment.value } }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    enabled,
  })
  return computed(() => (enabled.value ? readRate(query.data.value?.amount) : null))
}
