import { expect, test } from '../harness/app'
import type { Width } from '../harness/app'

const DIALOG = '[data-overlay="calculator"]'
const POPOVER = '.driver-popover'

/** The tour of the calculator dialog runs inside the open modal dialog: its buttons click, Done leaves the dialog open. */
for (const width of [1280, 390] as Width[]) {
  test(`the calculator's tour steps to Done over the open dialog at ${width}`, async ({ app }) => {
    await app.unlock()
    await app.at('/', { width })
    await app.page.eval(`const mod = await import('/src/shared/lib/tools.ts'); mod.openCalculator(); return true`)
    await app.waitFor(`return document.querySelector('${DIALOG} [data-calc-tour]') !== null`, 'the «?» button')
    await app.click(`${DIALOG} [data-calc-tour]`)
    await app.waitFor(`return document.querySelector('${POPOVER}') !== null`, 'the tour popover')
    for (let guard = 0; guard < 12; guard++) {
      const done = await app.page.eval<boolean>(
        `const match = /(\\d+)\\D+(\\d+)/.exec(document.querySelector('.driver-popover-progress-text')?.textContent ?? ''); return match !== null && match[1] === match[2]`,
      )
      await app.click('.driver-popover-next-btn')
      if (done) break
    }
    await app.waitFor(`return document.querySelector('${POPOVER}') === null`, 'the tour closed')
    expect(await app.exists(DIALOG)).toBe(true)
  })
}

test('Esc closes the tour first, the dialog stays', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  await app.page.eval(`const mod = await import('/src/shared/lib/tools.ts'); mod.openCalculator(); return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} [data-calc-tour]') !== null`, 'the «?» button')
  await app.click(`${DIALOG} [data-calc-tour]`)
  await app.waitFor(`return document.querySelector('${POPOVER}') !== null`, 'the tour popover')
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('${POPOVER}') === null`, 'the tour closed')
  expect(await app.exists(DIALOG)).toBe(true)
})
