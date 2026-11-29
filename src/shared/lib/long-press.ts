import { onScopeDispose } from 'vue'

/** How long a finger holds before it counts as a long press. */
export const LONG_PRESS_MS = 500
/** A finger that slid this far is scrolling, not holding. */
const SLOP_PX = 10
/** The click a lifting finger sends comes within this long after the lift. */
const LIFT_CLICK_MS = 500

export interface LongPressHandlers {
  onPointerdown: (event: PointerEvent) => void
  onPointermove: (event: PointerEvent) => void
  onPointerup: () => void
  onPointercancel: () => void
  onClickCapture: (event: MouseEvent) => void
}

/**
 * A finger holding an element (rule 16: on touch a long press is the right click). Bound on the element
 * itself (`v-bind`): a mouse is ignored, a finger that held calls `hold`, and the click the lift sends
 * is swallowed, so the row under it does not open as well.
 */
export function useLongPress(hold: () => void, enabled: () => boolean = () => true): LongPressHandlers {
  let timer: ReturnType<typeof setTimeout> | undefined
  let start: { x: number; y: number } | null = null
  /** 0: nothing to swallow; Infinity: the finger that held is still down; else when it lifted. */
  let liftedAt = 0

  const cancel = () => {
    clearTimeout(timer)
    timer = undefined
    start = null
  }
  onScopeDispose(cancel)

  const lift = () => {
    cancel()
    if (liftedAt === Number.POSITIVE_INFINITY) liftedAt = Date.now()
  }

  return {
    onPointerdown(event) {
      if (event.pointerType === 'mouse' || !enabled()) return
      cancel()
      liftedAt = 0
      start = { x: event.clientX, y: event.clientY }
      timer = setTimeout(() => {
        timer = undefined
        liftedAt = Number.POSITIVE_INFINITY
        hold()
      }, LONG_PRESS_MS)
    },
    onPointermove(event) {
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= SLOP_PX) cancel()
    },
    onPointerup: lift,
    onPointercancel: lift,
    onClickCapture(event) {
      if (!liftedAt) return
      const swallow = liftedAt === Number.POSITIVE_INFINITY || Date.now() - liftedAt < LIFT_CLICK_MS
      liftedAt = 0
      if (!swallow) return
      event.preventDefault()
      event.stopPropagation()
    },
  }
}
