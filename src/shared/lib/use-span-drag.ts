import { computed, type Ref, ref, toValue, type MaybeRefOrGetter } from 'vue'

import { type ChartSpan, SPAN_DRAG_PX, spanIndexes, spanOfKeys } from './chart-span'

export interface SpanDragOptions {
  /** The chart's points: days (`YYYY-MM-DD`) or months (`YYYY-MM`). */
  keys: MaybeRefOrGetter<readonly string[]>
  /** The point under a pointer `offset` px from the chart's left edge, the chart `width` px wide. */
  indexAt: (offset: number, width: number) => number | null
  /** Where a point sits, px. */
  xOf: (index: number) => number | undefined
  /** Half a bar's slot for a bar chart: the band covers whole bars. */
  pad?: MaybeRefOrGetter<number>
  /** The picked span (the page keeps it in the address). */
  span: Ref<ChartSpan | null | undefined>
}

/** The band of a span over the chart: its edges, px, and the points at its ends. */
export interface SpanBand {
  x1: number
  x2: number
  first: number
  last: number
}

interface Press {
  x: number
  index: number
  pointer: number
}

/**
 * The pointer on a time chart: a hover or a tap shows the readout of the point under it (`hovered`); a press that moves
 * more than {@link SPAN_DRAG_PX} sideways drags a span instead — shaded while it moves, kept on release. A press that
 * dragged eats the click that follows it, so a bar chart's click does not also pick a bar.
 */
export function useSpanDrag(options: SpanDragOptions) {
  const hovered = ref<number | null>(null)
  const draft = ref<[number, number] | null>(null)
  let press: Press | null = null
  let dragged = false

  function pointAt(event: PointerEvent): number | null {
    const rect = (event.currentTarget as Element).getBoundingClientRect()
    if (rect.width === 0 || !toValue(options.keys).length) return null
    return options.indexAt(event.clientX - rect.left, rect.width)
  }
  /** The drag keeps the pointer when it leaves the chart; a pointer the browser no longer tracks cannot be held. */
  function capture(event: PointerEvent, hold: boolean) {
    const target = event.currentTarget as Element | null
    try {
      if (hold) target?.setPointerCapture(event.pointerId)
      else if (target?.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
    } catch {
      // Not an active pointer (a synthetic event): the drag works without the capture.
    }
  }
  function reset() {
    press = null
    draft.value = null
  }

  function pointerdown(event: PointerEvent) {
    if (event.button > 0) return
    const index = pointAt(event)
    hovered.value = index
    dragged = false
    press = index === null ? null : { x: event.clientX, index, pointer: event.pointerId }
  }
  function pointermove(event: PointerEvent) {
    const index = pointAt(event)
    if (
      press &&
      press.pointer === event.pointerId &&
      (draft.value || Math.abs(event.clientX - press.x) > SPAN_DRAG_PX)
    ) {
      if (!draft.value) capture(event, true)
      draft.value = [press.index, index ?? press.index]
      hovered.value = null
      return
    }
    hovered.value = index
  }
  function pointerup(event: PointerEvent) {
    const picked = draft.value
    if (picked && picked[0] !== picked[1]) {
      const next = spanOfKeys(toValue(options.keys), picked[0], picked[1])
      if (next) options.span.value = next
      dragged = true
      hovered.value = null
    }
    capture(event, false)
    reset()
  }
  function pointercancel() {
    reset()
    hovered.value = null
  }
  function pointerleave() {
    if (!draft.value) hovered.value = null
  }
  /** A click right after a drag is the drag's own release. */
  function click(event: MouseEvent) {
    if (!dragged) return
    dragged = false
    event.stopImmediatePropagation()
  }

  const band = computed<SpanBand | null>(() => {
    const keys = toValue(options.keys)
    const ends = draft.value
      ? { first: Math.min(...draft.value), last: Math.max(...draft.value) }
      : spanIndexes(keys, options.span.value ?? null)
    if (!ends) return null
    const left = options.xOf(ends.first)
    const right = options.xOf(ends.last)
    if (left === undefined || right === undefined) return null
    const pad = toValue(options.pad) ?? 0
    return { x1: left - pad, x2: right + pad, ...ends }
  })

  return {
    hovered,
    band,
    dragging: computed(() => draft.value !== null),
    handlers: { pointerdown, pointermove, pointerup, pointercancel, pointerleave, click },
  }
}
