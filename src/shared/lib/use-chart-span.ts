import { computed, type WritableComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEventListener } from '@vueuse/core'

import { type ChartRange, type ChartSpan, rangeFromQuery, rangeQuery, spanFromQuery, spanQuery } from './chart-span'

/**
 * The span dragged on a page's time chart, kept in the address (`?from=&to=`) so Back and a reload keep it. Esc takes it
 * off while no dialog is open (a dialog's Esc closes the dialog).
 */
export function useChartSpan(): { span: WritableComputedRef<ChartSpan | null>; clear: () => void } {
  const route = useRoute()
  const router = useRouter()
  const span = computed<ChartSpan | null>({
    get: () => spanFromQuery(route.query),
    set: (value) => void router.replace({ query: { ...route.query, ...spanQuery(value) } }),
  })
  const clear = () => {
    span.value = null
  }
  useEventListener(document, 'keydown', (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !span.value || event.defaultPrevented) return
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
    clear()
  })
  return { span, clear }
}

/**
 * A chart's range in the address (`?range=quarter`, `?range=2026-03-12..2026-06-04` for «Период…»). Picking a range
 * takes the dragged span off in the same step.
 */
export function useChartRange<Preset extends string>(
  presets: readonly Preset[],
  fallback: Preset,
): WritableComputedRef<ChartRange<Preset>> {
  const route = useRoute()
  const router = useRouter()
  return computed<ChartRange<Preset>>({
    get: () => rangeFromQuery(route.query.range, presets, fallback),
    set: (value) =>
      void router.replace({ query: { ...route.query, range: rangeQuery(value, fallback), ...spanQuery(null) } }),
  })
}
