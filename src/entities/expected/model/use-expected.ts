import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api'

/** Every query of the planned and in-transit money sits under this key; the vault-sync map renews it. */
export const EXPECTED_KEY = ['expected'] as const

/** The items, open first by their latest date (`list_expected`, ADR 06). */
export const useExpectedList = () =>
  useQuery({
    queryKey: [...EXPECTED_KEY, 'list'],
    queryFn: () => call<ExpectedView[]>('list_expected'),
    placeholderData: keepPreviousData,
  })

/** Own and outside money on the way, each account's incoming and outgoing, the reserve (`get_in_transit_summary`). */
export const useInTransitSummary = () =>
  useQuery({
    queryKey: [...EXPECTED_KEY, 'summary'],
    queryFn: () => call<InTransitSummary>('get_in_transit_summary'),
    placeholderData: keepPreviousData,
  })
