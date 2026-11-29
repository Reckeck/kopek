import { ref } from 'vue'

import { spanBetween } from './month-calendar.lib'
import type { CalendarSpan } from './month-calendar.types'

const dayUnder = (event: PointerEvent): string | null => {
  const element = document.elementFromPoint(event.clientX, event.clientY)
  return element?.closest<HTMLElement>('[data-date]')?.dataset.date ?? null
}

/**
 * The pointer over the month calendar: a click picks a day; a mouse press dragged onto another day picks the span
 * between them (tinted while it moves, `done` on release) and eats the click that follows. A touch scrolls the page as
 * usual: on a phone a tap picks the day.
 */
export function useCalendarPointer(options: {
  enabled: () => boolean
  pick: (day: string) => void
  done: (span: CalendarSpan) => void
}) {
  const draft = ref<CalendarSpan | null>(null)
  let anchor: string | null = null
  let dragged = false

  function down(event: PointerEvent) {
    dragged = false
    anchor = null
    if (!options.enabled() || event.pointerType === 'touch' || event.button !== 0) return
    anchor = dayUnder(event)
  }
  function move(event: PointerEvent) {
    if (!anchor || !(event.buttons & 1)) return
    const day = dayUnder(event)
    if (!day || (day === anchor && !dragged)) return
    dragged = true
    draft.value = spanBetween(anchor, day)
  }
  function up() {
    if (dragged && draft.value) options.done(draft.value)
    anchor = null
    draft.value = null
  }
  /** A click on a day: picks it, unless it ends a drag. */
  function click(event: MouseEvent) {
    const day = (event.target as Element | null)?.closest<HTMLElement>('[data-date]')?.dataset.date
    if (dragged) {
      dragged = false
      return
    }
    if (day) options.pick(day)
  }
  return { draft, down, move, up, click }
}
