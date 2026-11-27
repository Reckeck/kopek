import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LONG_PRESS_MS, useLongPress } from './long-press'

const pointer = (pointerType: string, left = 0, top = 0) =>
  ({ pointerType, clientX: left, clientY: top }) as PointerEvent
const click = () => ({ preventDefault: vi.fn(), stopPropagation: vi.fn() }) as unknown as MouseEvent

describe('useLongPress', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const setup = () => {
    const hold = vi.fn()
    const handlers = effectScope().run(() => useLongPress(hold)) as ReturnType<typeof useLongPress>
    return { hold, handlers }
  }

  it('a finger held long enough calls hold and swallows the click of the lift', () => {
    const { hold, handlers } = setup()
    handlers.onPointerdown(pointer('touch'))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    expect(hold).toHaveBeenCalledOnce()
    handlers.onPointerup()
    const lift = click()
    handlers.onClickCapture(lift)
    expect(lift.preventDefault).toHaveBeenCalled()
  })

  it('a short tap, a slide and a mouse do nothing', () => {
    const { hold, handlers } = setup()
    handlers.onPointerdown(pointer('touch'))
    handlers.onPointerup()
    vi.advanceTimersByTime(LONG_PRESS_MS)
    handlers.onPointerdown(pointer('touch'))
    handlers.onPointermove(pointer('touch', 0, 30))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    handlers.onPointerdown(pointer('mouse'))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    expect(hold).not.toHaveBeenCalled()
    const tap = click()
    handlers.onClickCapture(tap)
    expect(tap.preventDefault).not.toHaveBeenCalled()
  })
})
