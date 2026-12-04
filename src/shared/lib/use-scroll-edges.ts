import { type MaybeRefOrGetter, onScopeDispose, reactive, toValue, watch } from 'vue'
import { useEventListener } from '@vueuse/core'

/** Which edges of a scroller have content beyond them (so a fade there tells "more this way"). */
export interface ScrollEdges {
  top: boolean
  bottom: boolean
  left: boolean
  right: boolean
}

/** Sub-pixel scroll positions must not flicker a fade on at the very end of a scroller. */
const EDGE_TOLERANCE = 1

export function readScrollEdges(element: HTMLElement): ScrollEdges {
  const maxTop = element.scrollHeight - element.clientHeight
  const maxLeft = element.scrollWidth - element.clientWidth
  const left = Math.abs(element.scrollLeft)
  return {
    top: element.scrollTop > EDGE_TOLERANCE,
    bottom: maxTop - element.scrollTop > EDGE_TOLERANCE,
    left: left > EDGE_TOLERANCE,
    right: maxLeft - left > EDGE_TOLERANCE,
  }
}

/**
 * The edges of a scroller that content continues past. A passive scroll listener, a ResizeObserver on the scroller
 * and its children (content growing inside a fixed-height box) and a MutationObserver on its direct children (new
 * rows); reads are throttled to one per frame, everything is released with the scope (rule 17).
 */
export function useScrollEdges(target: MaybeRefOrGetter<HTMLElement | null | undefined>): ScrollEdges {
  const edges = reactive<ScrollEdges>({ top: false, bottom: false, left: false, right: false })
  let frame = 0

  const update = () => {
    frame = 0
    const element = toValue(target)
    if (element) Object.assign(edges, readScrollEdges(element))
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }

  useEventListener(target, 'scroll', schedule, { passive: true })
  watch(
    () => toValue(target),
    (element, _previous, onCleanup) => {
      if (!element) return
      const resize = new ResizeObserver(schedule)
      const observeChildren = () => {
        resize.disconnect()
        resize.observe(element)
        for (const child of element.children) resize.observe(child)
      }
      const mutation = new MutationObserver(() => {
        observeChildren()
        schedule()
      })
      observeChildren()
      mutation.observe(element, { childList: true })
      schedule()
      onCleanup(() => {
        resize.disconnect()
        mutation.disconnect()
      })
    },
    { immediate: true, flush: 'post' },
  )
  onScopeDispose(() => cancelAnimationFrame(frame))
  return edges
}
