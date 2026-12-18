import { expect, test } from '../harness/app'

// «Счета и напоминания» (budget v2 D12, `/money/bills`): the utilities and the reminders one under the other, no tabs.
// A link from before (`?view=`) scrolls to its part; a utility bill opens its sheet in place.
const SECTIONS = '[data-bills-utilities], [data-bills-reminders]'
const fits = `return document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth`

for (const width of [1280, 390] as const) {
  test(`both parts are shown and a utility bill opens its sheet at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/bills', { width })
    await app.waitFor(`return document.querySelectorAll('${SECTIONS}').length === 2`, 'both parts')
    expect(await app.exists('[data-regular-views] [role="tablist"]')).toBe(false)
    await app.waitFor(
      `return document.querySelector('[data-bills-utilities] [data-utility-bill-card]') !== null`,
      'a bill',
    )
    await app.waitFor(
      `return document.querySelector('[data-bills-reminders] [data-reminders-soon]') !== null`,
      'the reminders',
    )
    expect(await app.page.eval<boolean>(fits)).toBe(true)
    await app.click('[data-bills-utilities] [data-utility-bill-card] [data-utility-readings]')
    await app.waitFor(`return location.search.includes('meter=')`, 'the sheet in the address')
    await app.waitFor(`return document.querySelector('[data-overlay^="utility"]') !== null`, 'the sheet')
    expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money/bills')
    expect(await app.page.eval<boolean>(fits)).toBe(true)
  })
}

for (const view of ['utilities', 'reminders'] as const) {
  test(`an old link with ?view=${view} scrolls to its part`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at(`/money/bills?view=${view}`, { width: 390 })
    await app.waitFor(`return document.querySelector('[data-bills-${view}]') !== null`, 'the part')
    await app.waitFor(
      `const top = document.querySelector('[data-bills-${view}]').getBoundingClientRect().top
       return top >= 0 && top < window.innerHeight / 2`,
      'the part scrolled into view',
    )
    expect(await app.page.eval<boolean>(fits)).toBe(true)
  })
}
