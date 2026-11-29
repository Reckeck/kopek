import { describe, expect, it } from 'vitest'
import { ref } from 'vue'

import type { ChartSpan } from './chart-span'
import { useSpanDrag } from './use-span-drag'

const KEYS = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']

/** A chart 100 px wide: a point every 20 px from 10 px on. */
function setup() {
  const span = ref<ChartSpan | null>(null)
  const drag = useSpanDrag({
    keys: KEYS,
    indexAt: (offset) => Math.min(KEYS.length - 1, Math.max(0, Math.round((offset - 10) / 20))),
    xOf: (index) => 10 + index * 20,
    span,
  })
  const target = { getBoundingClientRect: () => ({ left: 0, width: 100 }) }
  const event = (clientX: number) =>
    ({ clientX, pointerId: 1, button: 0, currentTarget: target }) as unknown as PointerEvent
  return { span, drag, event }
}

describe('useSpanDrag', () => {
  it('a hover or a short press shows the readout and picks nothing', () => {
    const { span, drag, event } = setup()
    drag.handlers.pointermove(event(30))
    expect(drag.hovered.value).toBe(1)
    drag.handlers.pointerdown(event(30))
    drag.handlers.pointermove(event(35))
    drag.handlers.pointerup(event(35))
    expect(span.value).toBeNull()
    expect(drag.hovered.value).toBe(1)
  })

  it('a press moved past the threshold drags a span, shaded while it moves and kept on release', () => {
    const { span, drag, event } = setup()
    drag.handlers.pointerdown(event(70))
    drag.handlers.pointermove(event(25))
    expect(drag.hovered.value).toBeNull()
    expect(drag.band.value).toMatchObject({ first: 1, last: 3, x1: 30, x2: 70 })
    drag.handlers.pointerup(event(25))
    expect(span.value).toEqual({ from: '2026-11-02', to: '2026-11-04' })
    expect(drag.band.value).toMatchObject({ first: 1, last: 3 })
  })

  it('eats the click that ends a drag', () => {
    const { drag, event } = setup()
    drag.handlers.pointerdown(event(10))
    drag.handlers.pointermove(event(90))
    drag.handlers.pointerup(event(90))
    let stopped = false
    drag.handlers.click({ stopImmediatePropagation: () => (stopped = true) } as unknown as MouseEvent)
    expect(stopped).toBe(true)
  })

  it('a cancelled press (the page scrolled) drops the draft', () => {
    const { span, drag, event } = setup()
    drag.handlers.pointerdown(event(10))
    drag.handlers.pointermove(event(60))
    drag.handlers.pointercancel()
    expect(drag.band.value).toBeNull()
    expect(span.value).toBeNull()
  })
})
