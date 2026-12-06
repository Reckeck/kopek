import { type App, expect, test } from '../harness/app'

const TABS = ['flow', 'year', 'categories', 'compare', 'inflation'] as const
const BODY: Record<(typeof TABS)[number], string> = {
  flow: '[data-report-flow] [data-paired-bars-chart]',
  year: '[data-report-year] [data-report-table]',
  categories: '[data-report-categories] [data-donut-chart]',
  compare: '[data-report-compare] [data-lines-chart]',
  inflation: '[data-report-inflation] [data-lines-chart]',
}
// The kinds are the picker «Отчёт» (budget rework W2, revised: no second row of tabs): a popover on a desktop, a sheet
// on a phone.
const KIND = '[data-reports-kind]'
const LABEL: Record<(typeof TABS)[number], string> = {
  flow: '^(Поток|Flow)$',
  year: '^(Год|Year)$',
  categories: '^(Категории|Categories)$',
  compare: '^(Сравнить|Compare)$',
  inflation: '^(Инфляция|Inflation)$',
}
async function openTab(app: App, kind: (typeof TABS)[number]) {
  await app.waitFor(`return document.querySelector('${KIND}') !== null`, 'the report picker')
  await app.click(KIND)
  await app.waitFor(`return document.querySelector('[data-overlay="option-picker"]') !== null`, 'the list of reports')
  await app.clickText('[data-overlay="option-picker"] button', LABEL[kind])
  await app.waitFor(`return document.querySelector('[data-overlay="option-picker"]') === null`, 'the list closed')
}

// «Отчёты» (budget sub-screen): five tabs, each an address of its own, and «‹ Бюджет» goes back to the same month.
for (const width of [1280, 390] as const) {
  test(`every report tab opens at ${width}`, async ({ app }) => {
    await app.unlock()
    await app.at('/money/reports/flow', { width })
    await app.waitFor(
      `return document.querySelector('[data-report-flow] [data-report-kpis]') !== null`,
      'the flow figures',
    )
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

test('the flow tab shows the four figures and the 12-month bars', async ({ app }) => {
  await app.unlock()
  await app.at('/money/reports/flow')
  await app.waitFor(`return document.querySelector('[data-paired-bars-chart]') !== null`, 'the bars')
  for (const kpi of ['income', 'spent', 'net', 'rate']) expect(await app.exists(`[data-kpi="${kpi}"]`)).toBe(true)
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-paired-bars-chart] rect').length`)).toBe(
    24,
  )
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
      `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/money/reports/year?month=2026-09'); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-report-year]') !== null`, 'the year report')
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
