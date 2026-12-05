import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readScrollEdges, useScrollEdges } from './use-scroll-edges'

function box(size: { scrollHeight: number; clientHeight: number; scrollWidth: number; clientWidth: number }) {
  const element = document.createElement('div')
  for (const [key, value] of Object.entries(size)) Object.defineProperty(element, key, { value, configurable: true })
  return element
}
const tall = { scrollHeight: 500, clientHeight: 100, scrollWidth: 100, clientWidth: 100 }
const wide = { scrollHeight: 100, clientHeight: 100, scrollWidth: 500, clientWidth: 100 }

describe('readScrollEdges', () => {
  it('at the top only the bottom continues', () => {
    expect(readScrollEdges(box(tall))).toEqual({ top: false, bottom: true, left: false, right: false })
  })
  it('in the middle both ends continue', () => {
    const element = box(tall)
    element.scrollTop = 200
    expect(readScrollEdges(element)).toMatchObject({ top: true, bottom: true })
  })
  it('at the bottom only the top continues', () => {
    const element = box(tall)
    element.scrollTop = 400
    expect(readScrollEdges(element)).toMatchObject({ top: true, bottom: false })
  })
  it('a sub-pixel gap at the end is not a continuation', () => {
    const element = box(tall)
    element.scrollTop = 399.5
    expect(readScrollEdges(element).bottom).toBe(false)
  })
  it('content that fits has no edges', () => {
    const element = box({ scrollHeight: 100, clientHeight: 100, scrollWidth: 100, clientWidth: 100 })
    expect(readScrollEdges(element)).toEqual({ top: false, bottom: false, left: false, right: false })
  })
  it('a horizontal strip continues to the right, then to the left', () => {
    const element = box(wide)
    expect(readScrollEdges(element)).toEqual({ top: false, bottom: false, left: false, right: true })
    element.scrollLeft = 400
    expect(readScrollEdges(element)).toEqual({ top: false, bottom: false, left: true, right: false })
  })
})

describe('useScrollEdges', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback, 0) as unknown as number)
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => clearTimeout(handle))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('follows scrolling, one read per frame, and stops with the scope', async () => {
    const element = box(tall)
    const scope = effectScope()
    const edges = scope.run(() => useScrollEdges(ref(element)))
    if (!edges) throw new Error('the scope is not active')
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(edges.bottom).toBe(true)
    expect(edges.top).toBe(false)

    element.scrollTop = 400
    element.dispatchEvent(new Event('scroll'))
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(edges).toMatchObject({ top: true, bottom: false })

    scope.stop()
    element.scrollTop = 0
    element.dispatchEvent(new Event('scroll'))
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(edges.top).toBe(true)
  })
})
