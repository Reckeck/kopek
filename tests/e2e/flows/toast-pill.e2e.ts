// Toasts are a compact pill at the top centre (owner, 24.12): the icon, the text on one line and «Отменить» inline;
// no page scrolls sideways under it.
import { expect, test } from '../harness/app'

const SHOW = `const { notify } = await import('/src/shared/lib/notify/index.ts')
  notify.success('Операция удалена', { description: 'Продукты · 900 ₽', action: { label: 'Отменить', onClick: () => {} } })
  return true`

type Box = { top: number; left: number; right: number; width: number; height: number }

for (const width of [1280, 390, 360] as const) {
  test(`${width}: a toast is a pill at the top centre with its action inline`, async ({ app }) => {
    await app.unlock()
    await app.at('/', { width })
    await app.page.eval(SHOW)
    await app.waitFor(`return document.querySelector('[data-sonner-toast][data-mounted="true"]') !== null`, 'the toast')
    await app.page.eval(`await new Promise((done) => setTimeout(done, 500)); return true`)
    const geometry = await app.page.eval<{ toast: Box; title: Box; action: Box; window: number; scroll: number }>(
      `const box = (node) => { const rect = node.getBoundingClientRect()
         return { top: rect.top, left: rect.left, right: rect.right, width: rect.width, height: rect.height } }
       const toast = document.querySelector('[data-sonner-toast]')
       return { toast: box(toast), title: box(toast.querySelector('[data-title]')), action: box(toast.querySelector('[data-button]')),
         window: window.innerWidth, scroll: document.documentElement.scrollWidth }`,
    )
    await app.screenshot(`toast-pill-${width}`)
    const { toast, title, action } = geometry
    expect(toast.top).toBeLessThan(80)
    expect(Math.abs(toast.left + toast.width / 2 - geometry.window / 2)).toBeLessThan(2)
    expect(toast.left).toBeGreaterThanOrEqual(8)
    expect(toast.right).toBeLessThanOrEqual(geometry.window - 8)
    expect(title.height).toBeLessThan(24)
    expect(action.top).toBeLessThan(toast.top + toast.height / 2)
    expect(action.left).toBeGreaterThan(title.left)
    expect(geometry.scroll).toBeLessThanOrEqual(geometry.window)
  })
}
