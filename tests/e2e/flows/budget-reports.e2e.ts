import { expect, test } from '../harness/app'
import { fitsWidth, reveal } from '../harness/review'

// «Итоги» (budget v2, `/money/review`): the figures of the period, the months, where the money went, what changed, two
// months side by side, the accounts and the capital. The hooks are the `data-review-*` ones of the blocks.
const BLOCKS = [
  '[data-review-head]',
  '[data-review-figures]',
  '[data-review-months]',
  '[data-review-where]',
  '[data-review-changes]',
  '[data-review-compare]',
  '[data-review-accounts]',
  '[data-review-capital]',
]

for (const width of [1280, 390] as const) {
  test(`«Итоги» draws every block and does not scroll sideways at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/review', { width })
    for (const block of BLOCKS) await reveal(app, block, `the block ${block}`)
    await app.waitFor(`return document.querySelectorAll('[data-review-figure]').length === 4`, 'the four figures')
    expect(await fitsWidth(app)).toBe(true)
    if (width === 390) {
      await app.page.viewport(360, 800, true)
      await app.waitFor(`return document.documentElement.clientWidth === 360`, 'the width')
      expect(await fitsWidth(app)).toBe(true)
    }
  })
}

test('the period chips are part of the address and the months follow them', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-review-period-chip]') !== null`, 'the chips')
  const kinds = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-review-period-chip]')].map((chip) => chip.dataset.reviewPeriodChip)`,
  )
  expect(kinds).toEqual(['month', 'quarter', 'year'])
  expect(await app.page.eval<string>(`return location.search`)).toBe('')
  await app.waitFor(`return document.querySelector('[data-review-months] [data-review-month]') !== null`, 'the months')
  for (const kind of ['quarter', 'year', 'month'] as const) {
    await app.click(`[data-review-period-chip="${kind}"]`)
    await app.waitFor(
      `return document.querySelector('[data-review-period-chip="${kind}"]').getAttribute('data-state') === 'on'`,
      `the ${kind} chip on`,
    )
    await app.waitFor(
      kind === 'month'
        ? `return !location.search.includes('period=')`
        : `return location.search.includes('period=${kind}')`,
      `the ${kind} in the address`,
    )
    await app.waitFor(`return document.querySelector('[data-review-figure]') !== null`, 'the figures of the period')
  }
})

test('the period in the address picks its chip', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review?period=year', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-review-period-chip="year"]')?.getAttribute('data-state') === 'on'`,
    'the year chip',
  )
  expect(await fitsWidth(app)).toBe(true)
})

test('a month row opens the month panel and leads to «Месяц» of that month at 1280', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-review-month], [data-review-month-column]') !== null`,
    'the months',
  )
  const month = await app.page.eval<string>(
    `const rows = [...document.querySelectorAll('[data-review-month-column]')]
     return rows.filter((row) => row.offsetParent !== null).at(-2).dataset.reviewMonthColumn`,
  )
  await app.click(`[data-review-month-column="${month}"]`)
  await app.waitFor(
    `return document.querySelector('[data-report-panel] [data-report-detail-open]') !== null`,
    'the panel',
  )
  expect(await app.page.eval<string>(`return document.querySelector('[data-report-detail]').dataset.reportPick`)).toBe(
    'month',
  )
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money/review')
  await app.click('[data-report-detail-open]')
  await app.waitFor(`return location.pathname === '/money' && location.search === '?month=${month}'`, 'the month page')
  await app.waitFor(`return document.querySelector('[data-month-block="hero"]') !== null`, 'the month')
})

test('a month row leads straight to «Месяц» of that month on a phone', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 390 })
  await app.waitFor(
    `return document.querySelector('[data-review-months-rows] [data-review-month]') !== null`,
    'the months',
  )
  const month = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-review-months-rows] [data-review-month]')].at(-2).dataset.reviewMonth`,
  )
  expect(await fitsWidth(app)).toBe(true)
  await app.click(`[data-review-months-rows] [data-review-month="${month}"]`)
  await app.waitFor(`return location.pathname === '/money' && location.search === '?month=${month}'`, 'the month page')
})

test('two months are compared: totals first, then the categories, and picking a month changes the table', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 1280 })
  await reveal(app, '[data-review-compare] [data-compare-row]', 'the compare rows')
  const kinds = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-compare-row]')].map((row) => row.dataset.compareKind)`,
  )
  expect(kinds[0]).toBe('total')
  const lastTotal = kinds.lastIndexOf('total')
  expect(kinds.slice(0, lastTotal + 1).every((kind) => kind === 'total')).toBe(true)
  const before = await app.text('[data-compare-picker="second"] [data-month-picker-trigger]')
  const target = await app.page.eval<string>(
    `const [year, month] = new Date().toISOString().slice(0, 7).split('-').map(Number)
     const back = new Date(year, month - 1 - 3, 1)
     return back.getFullYear() + '-' + String(back.getMonth() + 1).padStart(2, '0')`,
  )
  await app.click('[data-compare-picker="second"] [data-month-picker-trigger]')
  await app.waitFor(
    `return document.querySelector('[data-month-grid] [data-month="${target}"]') !== null`,
    'the month grid',
  )
  await app.click(`[data-month-grid] [data-month="${target}"]`)
  await app.waitFor(
    `return document.querySelector('[data-compare-picker="second"] [data-month-picker-trigger]').textContent.trim() !== ${JSON.stringify(before)}`,
    'the second month changed',
  )
  await app.waitFor(`return document.querySelector('[data-compare-row]') !== null`, 'the table again')
  expect(await fitsWidth(app)).toBe(true)
})

test('the accounts block lists the spending by account', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 390 })
  await reveal(app, '[data-review-accounts] [data-review-account]', 'an account row')
  expect(await fitsWidth(app)).toBe(true)
})

test('the capital block shows the start, the end and the change', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 1280 })
  await reveal(app, '[data-review-capital] [data-review-capital-figures]', 'the capital figures')
  expect(await app.exists('[data-review-capital-start]')).toBe(true)
  expect(await app.exists('[data-review-capital-end]')).toBe(true)
  expect(await app.text('[data-review-capital-end]')).toMatch(/\d/)
})

test('the personal inflation is offered at the advanced level', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 390 })
  await reveal(app, '[data-review-inflation]', 'the inflation block')
  expect(await fitsWidth(app)).toBe(true)
})

test('the old report addresses are gone', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 1280 })
  const names = await app.page.eval<string[]>(
    `return document.querySelector('#app').__vue_app__.config.globalProperties.$router.getRoutes().map((route) => String(route.name))`,
  )
  expect(names).toContain('money-review')
  expect(names).not.toContain('money-reports')
  expect(names).not.toContain('money-regular')
})

test('«Итоги» at 1440 has no sideways scroll', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/review', { width: 1280 })
  await app.page.viewport(1440, 900, false)
  await app.waitFor(`return document.querySelector('[data-review-figure]') !== null`, 'the figures')
  expect(await fitsWidth(app)).toBe(true)
})

for (const width of [1280, 390, 360] as const) {
  test(`«Куда уходит»: a parent opens its subcategories, a child is picked, the filter narrows the list at ${width}`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/review', { width })
    await reveal(app, '[data-review-where] [data-where-row="groceries"]', 'the groceries row')
    expect(await app.exists('[data-where-child]')).toBe(false)
    const parentTotal = await app.text('[data-where-row="groceries"] [data-where-pick]')
    await app.click('[data-where-row="groceries"] [data-review-row-toggle]')
    await app.waitFor(
      `return document.querySelector('[data-where-row="groceries"] [data-where-child]') !== null`,
      'a child',
    )
    expect(await app.text('[data-where-row="groceries"] [data-where-pick]')).toBe(parentTotal)
    expect(await app.page.eval<string>(`return location.search`)).toBe('')
    expect(await fitsWidth(app)).toBe(true)
    await app.click('[data-where-row="groceries"] [data-where-child-pick]')
    await app.waitFor(
      `return document.querySelector('[data-where-child-pick][aria-pressed="true"]') !== null`,
      'the child picked',
    )
    await app.click('[data-review-where] [data-review-filter-chip="fixed"]')
    await app.waitFor(
      `return document.querySelector('[data-where-row="groceries"]') === null`,
      'a flexible category hidden',
    )
    expect(await app.exists('[data-review-where] [data-where-row]')).toBe(true)
    expect(await fitsWidth(app)).toBe(true)
    await app.click('[data-review-where] [data-review-filter-chip="daily"]')
    await app.waitFor(`return document.querySelector('[data-where-row="groceries"]') !== null`, 'the flexible ones')
    await app.click('[data-review-where] [data-review-filter-chip="all"]')
    await app.waitFor(`return document.querySelector('[data-where-row="groceries"]') !== null`, 'all again')
  })
}
