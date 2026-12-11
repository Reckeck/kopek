import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { conversionDefaultRange, formatConversionMonths, parseConversionMonths } from '@/shared/lib/conversion-link'
import type { MonthRange } from '@/shared/lib/period'

/**
 * The period and the account of «Конвертация» live in the address (`?months=2026-11..2026-12&account=<id>`): a link, Back
 * and a reload bring the same report. A value equal to the default is left out of the address.
 */
export function useConversionUrl() {
  const route = useRoute()
  const router = useRouter()
  const standard = conversionDefaultRange()

  function write(patch: Record<string, string | undefined>) {
    const query: Record<string, unknown> = { ...route.query, ...patch }
    for (const key of Object.keys(query)) if (query[key] === undefined) delete query[key]
    void router.replace({ query: query as Record<string, string> })
  }

  const range = computed<MonthRange>({
    get: () => parseConversionMonths(route.query.months) ?? standard,
    set: (next) => {
      const same = next.from === standard.from && next.to === standard.to
      write({ months: same ? undefined : formatConversionMonths(next) })
    },
  })
  const account = computed<string>({
    get: () => (typeof route.query.account === 'string' ? route.query.account : ''),
    set: (next) => write({ account: next || undefined }),
  })
  return { range, account, standard }
}
