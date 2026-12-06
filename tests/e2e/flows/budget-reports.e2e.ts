import { type App, expect, test } from '../harness/app'

const TABS = ['flow', 'categories', 'inflation'] as const
const BODY: Record<(typeof TABS)[number], string> = {
  flow: '[data-report-flow] [data-flow-months-chart]',
  categories: '[data-report-categories] [data-trend-row]',
  inflation: '[data-report-inflation] [data-lines-chart]',
}
// The kinds are the picker «Отчёт» (budget rework W2, revised: no second row of tabs): a popover on a desktop, a sheet
// on a phone.
const KIND = '[data-reports-kind]'
const LABEL: Record<(typeof TABS)[number], string> = {
  flow: '^(Поток|Flow)$',
  categories: '^(Категории|Categories)$',
  inflation: '^(Инфляция|Inflation)$',
}
async function openTab(app: App, kind: (typeof TABS)[number]) {
  await app.waitFor(`return document.querySelector('${KIND}') !== null`, 'the report picker')
  await app.click(KIND)
  await app.waitFor(`return document.querySelector('[data-overlay="option-picker"]') !== null`, 'the list of reports')
  await app.clickText('[data-overlay="option-picker"] button', LABEL[kind])
  await app.waitFor(`return document.querySelector('[data-overlay="option-picker"]') === null`, 'the list closed')
}

// «Отчёты» (budget rework W6): three reports, each an address of its own.
for (const width of [1280, 390] as const) {
  test(`every report opens at ${width}`, async ({ app }) => {
    await app.unlock()
    await app.at('/money/reports/flow', { width })
    await app.waitFor(`return document.querySelector('[data-report-flow] [data-flow-sentence]') !== null`, 'the flow')
    for (const tab of TABS) {
      if (tab !== 'flow') await openTab(app, tab)
      await app.waitFor(`return location.pathname === '/money/reports/${tab}'`, `the ${tab} address`)
      await app.waitFor(`return document.querySelector(${JSON.stringify(BODY[tab])}) !== null`, `the ${tab} report`)
      expect(await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= window.innerWidth`)).toBe(
        true,
      )
    }
  })
}

test('the flow answers in a sentence, draws the months and picks one', async ({ app }) => {
  await app.unlock()
  await app.at('/money/reports/flow')
  await app.waitFor(`return document.querySelector('[data-flow-months-chart] [data-flow-month]') !== null`, 'the bars')
  expect(await app.text('[data-flow-sentence]')).toMatch(/Usually/)
  const chart = await app.page.eval<{ months: number; bars: number; partial: number; usual: boolean; nets: number }>(
    `const root = document.querySelector('[data-flow-months-chart]')
     return {
       months: root.querySelectorAll('[data-flow-month]').length,
       bars: root.querySelectorAll('[data-bar="income"], [data-bar="fixed"], [data-bar="flexible"]').length,
       partial: root.querySelectorAll('[data-flow-month][data-partial]').length,
       usual: root.querySelector('[data-flow-usual]') !== null,
       nets: root.querySelectorAll('[data-flow-net]').length,
     }`,
  )
  // Every month has its three bars and its own number of what stayed; only the running month is partial.
  expect(chart.bars).toBe(chart.months * 3)
  expect(chart.nets).toBe(chart.months)
  expect(chart).toMatchObject({ partial: 1, usual: true })
  expect(await app.exists('[data-flow-best]')).toBe(true)

  // A row of the table picks its month: the card under the chart is that month's, and it opens the month's flow.
  const first = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-flow-row-month]')].at(-1).dataset.flowRowMonth`,
  )
  await app.click(`[data-flow-row-month="${first}"] button`)
  await app.waitFor(`return document.querySelector('[data-report-month]').dataset.month === '${first}'`, 'the month')
  expect(await app.exists(`[data-flow-month="${first}"] [data-flow-month-picked]`)).toBe(true)
  await app.click('[data-report-month-open]')
  await app.waitFor(
    `return location.pathname === '/money' && location.search === '?month=${first}'`,
    'the month of the picked row',
  )
})

test('the categories rank by trend and compare the month with the usual or the previous one', async ({ app }) => {
  await app.unlock()
  await app.at('/money/reports/categories')
  await app.waitFor(`return document.querySelector('[data-trend-row]') !== null`, 'the trend table')
  const kinds = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-trend-row]')].map((row) => row.dataset.trend)`,
  )
  const order = ['up', 'flat', 'down', 'one_off', 'none']
  expect(kinds).toEqual([...kinds].sort((left, right) => order.indexOf(left) - order.indexOf(right)))
  const usual = await app.text('[data-trend-base]')
  await app.page.eval(
    `const tab = [...document.querySelectorAll('[data-categories-against] button')].at(-1)
     tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); tab.focus(); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-trend-base]').textContent.trim() !== ${JSON.stringify(usual)}`,
    'the previous month as the base',
  )
})

// W7: a selection opens the page's panel with the operations it is made of.
test('a picked month opens the panel with exactly that month’s operations', async ({ app }) => {
  await app.unlock()
  await app.at('/money/reports/flow', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-flow-row-month]') !== null`, 'the table')
  expect(await app.exists('[data-report-panel]')).toBe(false)
  const month = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-flow-row-month]')].at(-2).dataset.flowRowMonth`,
  )
  await app.click(`[data-flow-row-month="${month}"] button`)
  await app.waitFor(
    `return document.querySelector('[data-report-panel] [data-report-feed] [data-feed-row]') !== null`,
    'the feed',
  )
  expect(await app.page.eval<string>(`return document.querySelector('[data-report-detail]').dataset.reportPick`)).toBe(
    'month',
  )
  const feed = await app.page.eval<{ days: string[]; count: number; total: number }>(
    `const { call } = await import('/src/shared/api/ipc.ts'); const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
     const last = new Date(${month.slice(0, 4)}, ${Number(month.slice(5, 7))}, 0).getDate()
     const page = await call('list_transactions_page', { filter: emptyTxFilter({ from: '${month}-01', to: '${month}-' + String(last).padStart(2, '0') }), offset: 0, limit: 1 })
     const root = document.querySelector('[data-report-feed]')
     return { days: [...root.querySelectorAll('[data-feed-day]')].map((day) => day.dataset.feedDay), count: Number(root.querySelector('[data-feed-count]').textContent), total: page.total }`,
  )
  expect(feed.count).toBe(feed.total)
  expect(feed.days.length).toBeGreaterThan(0)
  expect(feed.days.every((day) => day.startsWith(month))).toBe(true)

  // An operation's card takes the panel's place; closing it shows the month again.
  await app.click('[data-report-feed] [data-tx-open]')
  await app.waitFor(`return document.querySelector('[data-detail-panel][data-overlay="tx-card"]') !== null`, 'the card')
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-detail-panel]').length`)).toBe(1)
  await app.click('[data-tx-card-close]')
  await app.waitFor(
    `return document.querySelector('[data-report-panel] [data-report-feed]') !== null`,
    'the month again',
  )
  await app.click('[data-detail-panel-close]')
  await app.waitFor(`return document.querySelector('[data-report-panel]') === null`, 'the panel closed')
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money/reports/flow')
})

test('a picked category opens the panel with its operations; on a phone it is a sheet', async ({ app }) => {
  await app.unlock()
  await app.at('/money/reports/categories', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-trend-row] [data-trend-pick]') !== null`, 'the trend table')
  const key = await app.page.eval<string>(`return document.querySelector('[data-trend-row]').dataset.trendRow`)
  await app.click(`[data-trend-row="${key}"] [data-trend-pick]`)
  await app.waitFor(`return document.querySelector('[data-report-panel] [data-report-feed]') !== null`, 'the panel')
  expect(await app.page.eval<string>(`return document.querySelector('[data-report-detail]').dataset.reportPick`)).toBe(
    'category',
  )
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-trend-row="${key}"] [data-trend-pick]').getAttribute('aria-pressed')`,
    ),
  ).toBe('true')
  expect(
    await app.page.eval<string>(`return document.querySelector('[data-report-detail-open]').getAttribute('href')`),
  ).toContain(`/money/category/${key}`)
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money/reports/categories')
  await app.click('[data-detail-panel-close]')
  await app.waitFor(`return document.querySelector('[data-report-panel]') === null`, 'the panel closed')

  await app.at('/money/reports/categories', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-trend-row] [data-trend-pick]') !== null`, 'the trend table')
  await app.click(`[data-trend-row="${key}"] [data-trend-pick]`)
  await app.waitFor(`return document.querySelector('[data-report-sheet] [data-report-feed]') !== null`, 'the sheet')
  expect(await app.exists('[data-detail-panel]')).toBe(false)
  expect(await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= window.innerWidth`)).toBe(true)
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-report-sheet]') === null`, 'the sheet closed')
})

test('the removed reports read as the flow', async ({ app }) => {
  await app.unlock()
  for (const kind of ['year', 'compare']) {
    await app.at(`/money/reports/${kind}`)
    await app.waitFor(`return document.querySelector('[data-report-flow]') !== null`, 'the flow')
  }
})

test('an unknown kind reads as the flow', async ({ app }) => {
  await app.unlock()
  await app.at('/money/reports/nonsense')
  await app.waitFor(`return document.querySelector('[data-report-flow]') !== null`, 'the flow')
})

test('the «Month» page returns to the same month from a report (budget rework W2: the reports are a page of the section)', async ({
  app,
}) => {
  await app.unlock()
  for (const width of [1280, 390] as const) {
    await app.at('/money?month=2026-09', { width })
    await app.waitFor(`return document.querySelector('[data-budget-head]') !== null`, 'the Budget')
    await app.page.eval(
      `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/money/reports/flow?month=2026-09'); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-report-flow]') !== null`, 'the flow report')
    await openTab(app, 'categories')
    await app.waitFor(`return location.pathname === '/money/reports/categories'`, 'the categories address')
    expect(await app.page.eval<string>('return location.search')).toBe('?month=2026-09')
    expect(await app.exists('[data-header-crumb]')).toBe(false)
    if (width === 390) {
      await app.page.eval(
        `document.querySelector('[data-budget-tabs] [role="tab"][id$="-trigger-money"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return true`,
      )
    } else {
      await app.click('[data-section-page="money"]')
    }
    await app.waitFor(
      `return location.pathname === '/money' && location.search === '?month=2026-09'`,
      `the Budget on the same month at ${width}`,
    )
  }
})
