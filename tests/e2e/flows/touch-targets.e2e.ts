import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { fitsWidth } from '../harness/review'

// Stabilize UI (C3): on a phone the controls found by the walk-through are at least 40 px in both directions; no page
// scrolls sideways at 360, 390 and 1440.
const SCREENS = [
  { name: 'capital', route: '/capital', targets: ['[data-range-switch] button', '[data-chart-period]'] },
  {
    name: 'account',
    route: '/capital?open=everyday',
    targets: ['button[aria-label^="Действия"]'],
    enter: '[data-store-row]',
    ready: '[data-account-balance]',
  },
  { name: 'person', route: '/contacts/mock-contact-sergey', targets: ['button[aria-label^="Действия"]'] },
  { name: 'categories', route: '/money/categories', targets: ['input[type="search"]', '[data-category-toggle]'] },
] as const

const SMALL = (selector: string) => `
  return [...document.querySelectorAll(${JSON.stringify(selector)})]
    .map((el) => el.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => Math.round(rect.width) + 'x' + Math.round(rect.height))
    .filter((size) => Math.min(...size.split('x').map(Number)) < 40)`

async function open(app: App, screen: (typeof SCREENS)[number], width: 390 | 1280) {
  await app.at(screen.route, { width })
  if ('enter' in screen) {
    await app.waitFor(`return document.querySelector(${JSON.stringify(screen.enter)}) !== null`, 'a row')
    await app.click(screen.enter)
    await app.waitFor(`return document.querySelector(${JSON.stringify(screen.ready)}) !== null`, 'the page')
  }
  await app.waitFor(`return document.querySelector(${JSON.stringify(screen.targets[0])}) !== null`, 'the first target')
}

for (const screen of SCREENS) {
  test(`${screen.name}: touch targets are 40 px and nothing scrolls sideways at 390 and 360`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await open(app, screen, 390)
    for (const selector of screen.targets) expect(await app.page.eval<string[]>(SMALL(selector)), selector).toEqual([])
    expect(await fitsWidth(app)).toBe(true)
    await app.page.viewport(360, 800, true)
    await app.waitFor(`return document.documentElement.clientWidth === 360`, 'the width')
    for (const selector of screen.targets) expect(await app.page.eval<string[]>(SMALL(selector)), selector).toEqual([])
    expect(await fitsWidth(app)).toBe(true)
  })

  test(`${screen.name}: no sideways scroll at 1440`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await open(app, screen, 1280)
    await app.page.viewport(1440, 900, false)
    await app.waitFor(`return document.documentElement.clientWidth >= 1425`, 'the width')
    expect(await fitsWidth(app)).toBe(true)
  })
}
