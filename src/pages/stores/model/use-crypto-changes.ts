import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The price move of each coin over the last day by ticker (`get_summary`), for the coin rows. */
export function useCryptoChanges() {
  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: () => call<PortfolioSummary>('get_summary'),
    staleTime: 60_000,
  })
  return computed(() => {
    const changes = new Map<string, number>()
    for (const stat of summary.data.value?.assets ?? []) {
      if (stat.change_24h_pct !== null) changes.set(stat.asset.symbol, Number(stat.change_24h_pct))
    }
    return changes
  })
}
