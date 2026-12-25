import { expect, test } from '../harness/app'

// The utilities on «Скоро» (`/money/upcoming`, soon-notices; were «Счета и напоминания», budget v2 D12): a part of the
// page, no tabs. A link with `?view=utilities` scrolls to it; a utility bill opens its sheet in place.
const fits = `return document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth`

for (const width of [1280, 390] as const) {
  test(`the utilities are shown and a utility bill opens its sheet at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/upcoming', { width })
    await app.waitFor(`return document.querySelector('[data-bills-utilities]') !== null`, 'the utilities')
    expect(await app.exists('[data-regular-views] [role="tablist"]')).toBe(false)
    await app.waitFor(
      `return document.querySelector('[data-bills-utilities] [data-utility-bill-card]') !== null`,
      'a bill',
    )
    expect(await app.page.eval<boolean>(fits)).toBe(true)
    await app.click('[data-bills-utilities] [data-utility-bill-card] [data-utility-readings]')
    await app.waitFor(`return location.search.includes('meter=')`, 'the sheet in the address')
    await app.waitFor(`return document.querySelector('[data-overlay^="utility"]') !== null`, 'the sheet')
    expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money/upcoming')
    expect(await app.page.eval<boolean>(fits)).toBe(true)
  })
}

for (const view of ['utilities'] as const) {
  test(`an old link with ?view=${view} scrolls to its part`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at(`/money/upcoming?view=${view}`, { width: 390 })
    await app.waitFor(`return document.querySelector('[data-bills-${view}]') !== null`, 'the part')
    await app.waitFor(
      `const box = document.querySelector('[data-bills-${view}]').getBoundingClientRect()
       return box.top >= 0 && box.top < window.innerHeight / 2 || box.top > 0 && box.bottom <= window.innerHeight`,
      'the part scrolled into view',
    )
    expect(await app.page.eval<boolean>(fits)).toBe(true)
  })
}
