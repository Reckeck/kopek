import { afterEach, describe, expect, it, vi } from 'vitest'

import { motionAllowed, viewTransitionsAllowed } from './motion-allowed'
import { withViewTransition } from './view-transition'

const root = document.documentElement

interface Started {
  finish(): void
}

/** A stand-in for the browser's API: runs the callback at once, finishes on demand. */
function installApi(): { calls: () => number; last: () => Started } {
  let calls = 0
  let last: Started = { finish: () => {} }
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: (callback: () => Promise<void>) => {
      calls += 1
      const updateCallbackDone = Promise.resolve().then(callback)
      let finish = () => {}
      const finished = new Promise<void>((resolve) => {
        finish = resolve
      })
      last = { finish }
      return { ready: updateCallbackDone, updateCallbackDone, finished, skipTransition: () => {} }
    },
  })
  return { calls: () => calls, last: () => last }
}

function reduceMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce') }))
}

afterEach(() => {
  delete root.dataset.motion
  delete root.dataset.engine
  delete root.dataset.vt
  Reflect.deleteProperty(document, 'startViewTransition')
  vi.unstubAllGlobals()
})

describe('withViewTransition', () => {
  it('runs the update directly when the API is missing', async () => {
    reduceMotion(false)
    const update = vi.fn()
    await withViewTransition(update)
    expect(update).toHaveBeenCalledOnce()
    expect(root.dataset.vt).toBeUndefined()
  })

  it('runs the update directly when motion is reduced or switched off', async () => {
    const api = installApi()
    reduceMotion(true)
    const update = vi.fn()
    await withViewTransition(update)
    reduceMotion(false)
    root.dataset.motion = 'off'
    await withViewTransition(update)
    expect(update).toHaveBeenCalledTimes(2)
    expect(api.calls()).toBe(0)
    expect(motionAllowed()).toBe(false)
  })

  it('runs the update directly on the closed engine gate', async () => {
    const api = installApi()
    reduceMotion(false)
    root.dataset.engine = 'webkitgtk'
    const update = vi.fn()
    await withViewTransition(update)
    expect(update).toHaveBeenCalledOnce()
    expect(api.calls()).toBe(0)
    expect(motionAllowed()).toBe(true)
    expect(viewTransitionsAllowed()).toBe(false)
  })

  it('names the area on the root while the transition runs', async () => {
    const api = installApi()
    reduceMotion(false)
    const update = vi.fn()
    await withViewTransition(update, 'panel')
    expect(update).toHaveBeenCalledOnce()
    expect(root.dataset.vt).toBe('panel')
    api.last().finish()
    await vi.waitFor(() => expect(root.dataset.vt).toBeUndefined())
  })

  it('skips a transition while another one runs, and still updates', async () => {
    const api = installApi()
    reduceMotion(false)
    await withViewTransition(() => {})
    const second = vi.fn()
    await withViewTransition(second)
    expect(second).toHaveBeenCalledOnce()
    expect(api.calls()).toBe(1)
    api.last().finish()
    await vi.waitFor(() => expect(root.dataset.vt).toBeUndefined())
    await withViewTransition(() => {})
    expect(api.calls()).toBe(2)
    api.last().finish()
    await vi.waitFor(() => expect(root.dataset.vt).toBeUndefined())
  })
})
