import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import type { Ref } from 'vue'

import { call } from '@/shared/api/ipc'

/** The capital by account at the end of `date` (`get_capital_at`); the figures stay while another day loads. */
export function useCapitalAt(date: Ref<string>) {
  return useQuery({
    queryKey: ['capital-at', date],
    queryFn: () => call<CapitalAt>('get_capital_at', { date: date.value }),
    placeholderData: keepPreviousData,
  })
}
