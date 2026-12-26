import { computed, type Ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { type ChartRange, isPeriod } from '@/shared/lib/chart-span'
import { dayKey } from '@/shared/lib/period'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * The day «Капитал» is read at: the one picked in the header (`?at=2026-09-30`, kept in the address), else the last
 * day of a period chosen in the range switch, else today. A range chosen anew takes the picked day off; a day today
 * or later is today, and `reset` pins today so a period's end does not bring the past back.
 */
export function useCapitalDate(range: Ref<ChartRange<string>>) {
  const route = useRoute()
  const router = useRouter()
  const today = computed(() => dayKey())
  const picked = computed(() =>
    typeof route.query.at === 'string' && DAY.test(route.query.at) ? route.query.at : null,
  )
  const date = computed(() => {
    const day = picked.value ?? (isPeriod(range.value) ? range.value.to : today.value)
    return [day, today.value].sort()[0]
  })
  const live = computed(() => date.value >= today.value)
  const setAt = (at: string | undefined) => void router.replace({ query: { ...route.query, at } })
  watch(
    () => (isPeriod(range.value) ? `${range.value.from}..${range.value.to}` : range.value),
    () => picked.value && setAt(undefined),
  )
  return {
    date,
    live,
    today,
    pick: (day: string | null) => setAt(day ?? undefined),
    reset: () => setAt(today.value),
  }
}
