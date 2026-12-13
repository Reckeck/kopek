import { afterAll, beforeAll, expect, it } from 'vitest'

import { connect } from '../harness/app'

/**
 * A change of page runs a view transition (`withViewTransition`, styles.css); the tabs that changed it stay still
 * meanwhile (owner, 13.12: the open tab used to fly from the old tab to the new one over the strip). The animations
 * are paused at sampled times and every tab of the bar is located where the transition paints it: live (not named)
 * or inside the picture of a named area, old and new. None may stand more than half a pixel off its own place.
 */

const TOLERANCE = 0.5
const TIMES = [0, 40, 75, 110, 145]

let app: Awaited<ReturnType<typeof connect>>

beforeAll(async () => {
  app = await connect({ animations: true })
  await app.open()
  await app.unlock({ locale: 'ru' })
  // The browser checks switch motion off (`data-motion`, reduced motion); this file is about motion.
  await app.page.send('Emulation.setEmulatedMedia', { features: [] })
})
afterAll(async () => {
  await app?.page.eval(`document.documentElement.dataset.motion = 'off'; return true`).catch(() => {})
  await app?.close()
})

/** The bar and every tab in it, in document order. */
const PARTS = `(bar) => { const el = document.querySelector(bar); return [...new Set([el, ...el.querySelectorAll('a, button, [role="tab"]')])] }`
const BOX = `(node) => { const box = node.getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width } }`

/** Click a tab the way a pointer does (reka's tabs select on `mousedown`), then pause the transition it started. */
async function startTransition(bar: string, tab: string): Promise<number> {
  return app.page.eval<number>(`
    const parts = ${PARTS}, box = ${BOX}
    const root = document.documentElement
    window.__vtBefore = parts(${JSON.stringify(bar)}).map(box)
    // The named areas of the old picture, measured the way the transition will name them.
    root.dataset.vt = 'page'
    window.__vtAreas = {}
    for (const node of document.querySelectorAll('*')) {
      const name = getComputedStyle(node).viewTransitionName
      if (name && name !== 'none') window.__vtAreas[name] = box(node)
    }
    delete root.dataset.vt
    const target = document.querySelector(${JSON.stringify(tab)})
    const at = target.getBoundingClientRect()
    const init = { bubbles: true, cancelable: true, button: 0, clientX: at.x + at.width / 2, clientY: at.y + at.height / 2 }
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) target.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, init))
    target.click()
    const deadline = performance.now() + 3000
    let running = []
    while (!running.length && performance.now() < deadline) {
      await new Promise((done) => requestAnimationFrame(done))
      running = document.getAnimations().filter((animation) => animation.effect?.pseudoElement?.startsWith('::view-transition'))
    }
    for (const animation of running) animation.pause()
    window.__vtRunning = running
    return running.length`)
}

/** The largest distance of a tab of the bar from its own place, as painted at `time` ms into the transition. */
function offsetAt(bar: string, time: number): Promise<number> {
  return app.page.eval<number>(`
    const parts = ${PARTS}, box = ${BOX}
    for (const animation of window.__vtRunning) animation.currentTime = ${time}
    await new Promise((done) => requestAnimationFrame(done))
    const root = document.documentElement
    const group = (name) => {
      const style = getComputedStyle(root, '::view-transition-group(' + name + ')')
      const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform)
      return { x: matrix.e, y: matrix.f, width: parseFloat(style.width) }
    }
    const areaOf = (node) => {
      for (let at = node; at; at = at.parentElement) {
        const name = getComputedStyle(at).viewTransitionName
        if (name && name !== 'none') return { name, now: box(at) }
      }
      return null
    }
    const before = window.__vtBefore
    let worst = 0
    parts(${JSON.stringify(bar)}).forEach((node, index) => {
      const now = box(node)
      const was = before[index]
      const area = areaOf(node)
      if (!area) {
        // Live: drawn where it is; it must also be where it was.
        if (was) worst = Math.max(worst, Math.abs(now.x - was.x), Math.abs(now.y - was.y), Math.abs(now.width - was.width))
        return
      }
      const painted = group(area.name)
      const copies = [[now, area.now]]
      if (was && window.__vtAreas[area.name]) copies.push([was, window.__vtAreas[area.name]])
      for (const [own, frame] of copies) {
        const scale = painted.width / frame.width
        const x = painted.x + (own.x - frame.x) * scale
        const y = painted.y + (own.y - frame.y) * scale
        worst = Math.max(worst, Math.abs(x - own.x), Math.abs(y - own.y))
      }
    })

    return worst`)
}

async function finish() {
  await app.page.eval(`for (const animation of window.__vtRunning ?? []) animation.finish(); return true`)
}

async function expectStill(bar: string, tab: string) {
  await app.waitFor(`return document.querySelector(${JSON.stringify(tab)}) !== null`, `${tab} to exist`)
  await app.page.eval(`delete document.documentElement.dataset.motion; return true`)
  expect(await startTransition(bar, tab), 'a view transition runs').toBeGreaterThan(0)
  // Only the page area is pictured: a tab with a name of its own is drawn over the strip, wherever it was captured.
  const pictured = await app.page.eval<string[]>(
    `return [...new Set(window.__vtRunning.map((animation) => animation.effect.pseudoElement.replace(/.*\\((.*)\\)/, '$1')))]`,
  )
  expect(pictured).toEqual(['page'])
  try {
    for (const time of TIMES) expect(await offsetAt(bar, time), `offset at ${time} ms`).toBeLessThanOrEqual(TOLERANCE)
  } finally {
    await finish()
  }
}

it('the phone bottom bar stays in place while the page changes', async () => {
  await app.at('/money/operations', { width: 390 })
  await expectStill('nav[data-tour="bottom-nav"]', 'nav[data-tour="bottom-nav"] a[href="/"]')
})

it('the tab row of «Бюджет» stays in place while its page changes', async () => {
  await app.at('/money', { width: 390 })
  await expectStill('[data-route-tabs]', '[data-route-tabs] [data-state="inactive"]')
})
