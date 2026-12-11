import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from './ipc'

/** The query root of the conversion report: a vault change refreshes every period and the «any» check at once. */
export const CONVERSION_REPORT_KEY = 'conversion-report'

/** The whole life of a vault, both days inclusive: the «is there anything to report» check reads it. */
const EVER = { from: '1970-01-01', to: '2999-12-31' }

/**
 * «Конвертация» of `first..last` (`YYYY-MM-DD`), for every account or for `store` with its sub-accounts
 * (`get_conversion_report`, card-fx D8). The previous period stays on screen while the next one loads (rule 17).
 */
export const useConversionReport = (
  first: MaybeRefOrGetter<string>,
  last: MaybeRefOrGetter<string>,
  store: MaybeRefOrGetter<string> = '',
) =>
  useQuery({
    queryKey: computed(() => [CONVERSION_REPORT_KEY, toValue(first), toValue(last), toValue(store)]),
    placeholderData: keepPreviousData,
    queryFn: () =>
      call<ConversionReport>('get_conversion_report', {
        input: { from: toValue(first), to: toValue(last), ...(toValue(store) ? { store_id: toValue(store) } : {}) },
      }),
  })

/**
 * Whether the vault has at least one payment with a receipt (a price in another currency), i.e. whether the view
 * «Конвертация» has anything to say. One report over all time, read once and kept a minute: the vault has no index of
 * receipts, and the report is the same single pass the view itself makes. `undefined` until it arrives.
 */
export const useHasConversions = () =>
  useQuery({
    queryKey: [CONVERSION_REPORT_KEY, 'any'],
    staleTime: 60_000,
    queryFn: () => call<ConversionReport>('get_conversion_report', { input: EVER }),
    select: (report) => report.operations.length > 0,
  })
