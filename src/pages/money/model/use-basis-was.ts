import { type InjectionKey, type Ref, inject, onScopeDispose, provide, ref, watch } from 'vue'

import { useReportBasisStore } from '@/shared/store'

const BASIS_FLIP: InjectionKey<Ref<number>> = Symbol('basis-flip')
/** A figure that changes this soon after a flip of the reading changed because of it. */
const FLIP_WINDOW_MS = 3000
/** How long «old → new» stays: the hold and the fade of `.basis-was`. */
const SHOWN_MS = 1900

/** Remembers when the reading was flipped on the page; a change of the month is not a flip. */
export function provideBasisFlip(month: Ref<string>) {
  const reading = useReportBasisStore()
  const flippedAt = ref(0)
  watch(
    () => reading.basis,
    () => {
      flippedAt.value = Date.now()
    },
    { flush: 'sync' },
  )
  watch(
    month,
    () => {
      flippedAt.value = 0
    },
    { flush: 'sync' },
  )
  provide(BASIS_FLIP, flippedAt)
}

/**
 * What a figure showed before the reading was flipped, for a moment after the flip (budget rework W3d): the owner
 * could not see what the switch changes. Null otherwise, and for a figure the flip left as it was.
 */
export function useBasisWas(value: () => string | number | null | undefined) {
  const flippedAt = inject(BASIS_FLIP, ref(0))
  const was = ref<number | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(value, (now, before) => {
    if (now == null || before == null || Date.now() - flippedAt.value > FLIP_WINDOW_MS) return
    if (Math.abs(Number(now) - Number(before)) < 0.5) return
    was.value = Number(before)
    clearTimeout(timer)
    timer = setTimeout(() => {
      was.value = null
    }, SHOWN_MS)
  })
  onScopeDispose(() => clearTimeout(timer))
  return was
}
