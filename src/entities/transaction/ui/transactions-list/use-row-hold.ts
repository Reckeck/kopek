import { type Ref, onScopeDispose } from 'vue'
import { useEventListener } from '@vueuse/core'

/** How long a finger holds a row before picking starts. */
const HOLD_MS = 500
/** A finger that slid this far is scrolling, not holding. */
const SLOP_PX = 10
/** The click a lifting finger sends comes within this long after the lift. */
const LIFT_CLICK_MS = 500

/**
 * A finger holding a row (board 372546: «Долгое нажатие включает выбор»): `hold` gets the row's id.
 * The finger lifting after a hold is not a tap: the click that follows is swallowed, so the row
 * does not open its card or untick itself at once.
 */
export function useRowHold(root: Ref<HTMLElement | null>, enabled: () => boolean, hold: (id: string) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let start: { x: number; y: number } | null = null
  /** 0: no hold to swallow a click for; Infinity: the finger is still down; else when it lifted. */
  let liftedAt = 0

  const cancel = () => {
    clearTimeout(timer)
    timer = undefined
    start = null
  }
  onScopeDispose(cancel)

  useEventListener(root, 'pointerdown', (event: PointerEvent) => {
    if (!enabled()) return
    const id = (event.target as Element | null)?.closest<HTMLElement>('[data-tx-row]')?.dataset.txRow
    if (!id) return
    cancel()
    start = { x: event.clientX, y: event.clientY }
    timer = setTimeout(() => {
      timer = undefined
      liftedAt = Number.POSITIVE_INFINITY
      hold(id)
    }, HOLD_MS)
  })
  useEventListener(root, 'pointermove', (event: PointerEvent) => {
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= SLOP_PX) cancel()
  })
  useEventListener(
    window,
    ['pointerup', 'pointercancel'],
    () => {
      cancel()
      if (liftedAt === Number.POSITIVE_INFINITY) liftedAt = Date.now()
    },
    { capture: true },
  )
  useEventListener(
    window,
    'click',
    (event: MouseEvent) => {
      if (!liftedAt) return
      const swallow = liftedAt === Number.POSITIVE_INFINITY || Date.now() - liftedAt < LIFT_CLICK_MS
      if (liftedAt !== Number.POSITIVE_INFINITY) liftedAt = 0
      if (!swallow) return
      event.preventDefault()
      event.stopPropagation()
    },
    { capture: true },
  )
}
