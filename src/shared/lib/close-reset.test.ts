import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, watch } from 'vue'

import { useHeldWhileClosed, useResetAfterClose, useShownWhileOpen } from './close-reset'
import { EXIT_MS } from './late-portal'

/** Runs a composable in its own effect scope, as a component would. */
const inScope = <Value>(setup: () => Value) => effectScope().run(setup) as Value

describe('useResetAfterClose', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('resets only after the exit animation, not when the layer starts to close', async () => {
    const open = ref(true)
    const reset = vi.fn()
    effectScope().run(() => useResetAfterClose(open, reset))
    open.value = false
    await nextTick()
    vi.advanceTimersByTime(EXIT_MS - 1)
    expect(reset).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(reset).toHaveBeenCalledOnce()
  })

  it('opening again before the end resets at once, ahead of the watchers that fill the layer', async () => {
    const open = ref(true)
    const calls: string[] = []
    effectScope().run(() => {
      watch(open, (isOpen) => isOpen && calls.push('fill'))
      useResetAfterClose(open, () => calls.push('reset'))
    })
    open.value = false
    await nextTick()
    vi.advanceTimersByTime(100)
    open.value = true
    await nextTick()
    vi.advanceTimersByTime(EXIT_MS)
    expect(calls).toEqual(['reset', 'fill'])
  })

  it('a disposed scope never resets', async () => {
    const open = ref(true)
    const reset = vi.fn()
    const scope = effectScope()
    scope.run(() => useResetAfterClose(open, reset))
    open.value = false
    await nextTick()
    scope.stop()
    vi.advanceTimersByTime(EXIT_MS)
    expect(reset).not.toHaveBeenCalled()
  })
})

describe('useHeldWhileClosed', () => {
  it('follows the value while open and keeps the last one while closed', async () => {
    const open = ref(true)
    const item = ref<string | null>('a')
    const shown = inScope(() => useHeldWhileClosed(open, item))
    item.value = 'b'
    await nextTick()
    expect(shown.value).toBe('b')
    open.value = false
    item.value = null
    await nextTick()
    expect(shown.value).toBe('b')
    item.value = 'c'
    open.value = true
    await nextTick()
    expect(shown.value).toBe('c')
  })

  it('a value cleared just before its layer closes, in the same step, is kept', async () => {
    const open = ref(true)
    const item = ref<string | null>('tx:1')
    const shown = inScope(() => useHeldWhileClosed(open, item))
    item.value = null
    open.value = false
    await nextTick()
    expect(shown.value).toBe('tx:1')
  })
})

describe('useShownWhileOpen', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('stays shown through the exit animation and through an opening before its end', () => {
    const open = ref(false)
    const shown = inScope(() => useShownWhileOpen(open))
    expect(shown.value).toBe(false)
    open.value = true
    expect(shown.value).toBe(true)
    open.value = false
    vi.advanceTimersByTime(100)
    expect(shown.value).toBe(true)
    open.value = true
    vi.advanceTimersByTime(EXIT_MS)
    expect(shown.value).toBe(true)
    open.value = false
    vi.advanceTimersByTime(EXIT_MS)
    expect(shown.value).toBe(false)
  })
})
