import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const ROUTER = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`
const WIDTHS = [1280, 390] as const
const ready = `return document.querySelector('[data-flow-free]') !== null && document.querySelector('[data-flow-group="flexible"]') !== null`
const CATEGORY = '[data-flow-group="flexible"] [data-flow-row^="category:"]'
/** Open the flexible group unless it already is (a desktop starts with it open, a phone with every group closed). */
const openFlexible = `const group = document.querySelector('[data-flow-group="flexible"]')
  if (!group.hasAttribute('data-open')) group.querySelector('[data-flow-toggle]').click()
  return true`

for (const width of WIDTHS) {
  test(`the plan, the limits and the goals open from the flow at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money', { width })
    await app.waitFor(ready, 'the page')
    for (const [bar, overlay] of [
      ['limits', 'budget-limits'],
      ['plan', 'budget-plan'],
      ['goals', 'budget-goals'],
    ] as const) {
      await app.click(`[data-bar="${bar}"]`)
      await app.waitFor(`return document.querySelector('[data-overlay="${overlay}"]') !== null`, `the ${bar} sheet`)
      await app.press('Escape')
      await app.waitFor(
        `return document.querySelector('[data-overlay="${overlay}"]') === null`,
        `the ${bar} sheet closed`,
      )
    }
  })

  // The pages of «Бюджет» (budget rework W2, revised): sub-items of the sidebar's «Бюджет» on a desktop and no row in
  // the content; one tab row over the page on a phone, where the top bar names the section.
  test(`the «Reports» page opens the reports of the same month at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money?month=2026-11', { width })
    await app.waitFor(ready, 'the page')
    const phone = width === 390
    const pages = phone ? '[data-budget-tabs] [role="tab"]' : '[data-section-pages] [data-section-page]'
    const names = await app.page.eval<string[]>(
      `return [...document.querySelectorAll(${JSON.stringify(pages)})].map((page) => page.textContent.trim())`,
    )
    expect(names).toEqual(['Month', 'Operations', 'Payments', 'Reports'])
    expect(await app.exists('[data-budget-tabs]')).toBe(phone)
    if (phone) {
      expect(await app.text('header h1')).toBe('Budget')
      await app.page.eval(
        `document.querySelector('[data-budget-tabs] [role="tab"][id$="-trigger-money-reports"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return true`,
      )
    } else {
      await app.click('[data-section-page="money-reports"]')
    }
    await app.waitFor(`return location.pathname.endsWith('/money/reports')`, 'the reports')
    expect(await app.page.eval<string>(`return location.search`)).toContain('month=2026-11')
    expect(await app.exists('[data-budget-tabs]')).toBe(phone)
    // One row of tabs at most: the report kinds are a select, not a second row.
    expect(await app.page.eval<number>(`return document.querySelectorAll('main [role="tablist"]').length`)).toBe(
      phone ? 1 : 0,
    )
    if (!phone) {
      expect(await app.exists('[data-section-page="money-reports"][aria-current="page"]')).toBe(true)
      expect(await app.text('header h1')).toBe('Reports')
    }
  })

  test(`the page does not overflow sideways and the category names are whole at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money', { width })
    await app.waitFor(ready, 'the page')
    await app.page.eval(openFlexible)
    await app.waitFor(`return document.querySelector('${CATEGORY}') !== null`, 'the category rows')
    expect(
      await app.page.eval<boolean>(
        `return document.documentElement.scrollWidth <= document.documentElement.clientWidth`,
      ),
    ).toBe(true)
    const cut = await app.page.eval<string[]>(
      `return [...document.querySelectorAll('[data-flow-name]')].filter((name) => name.scrollWidth > name.clientWidth + 1).map((name) => name.textContent)`,
    )
    expect(cut).toEqual([])
  })
}

test('an action button opens the limits sheet on its category and a dismissal hides the action', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money')
  await app.waitFor(`return document.querySelector('[data-todo]') !== null`, 'an action')
  const code = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-todo]')].find((row) => ['overspent', 'forecast_over', 'growing_unlimited'].includes(row.dataset.todo))?.dataset.todo ?? ''`,
  )
  expect(code).not.toBe('')
  await app.page.eval(`document.querySelector('[data-todo="${code}"] [data-todo-primary]').click(); return true`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-limits"] [data-focus-row]') !== null || document.querySelector('[data-overlay="budget-limits"]') !== null`,
    'the limits sheet',
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-limits"]') === null`, 'the sheet closed')
  const before = await app.page.eval<number>(`return document.querySelectorAll('[data-todo]').length`)
  await app.page.eval(`document.querySelector('[data-todo] [data-todo-dismiss]').click(); return true`)
  await app.waitFor(`return document.querySelectorAll('[data-todo]').length < ${before}`, 'the action gone')
})

test('a category row opens the panel with the chart and the feed, Escape closes it at 1280', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the page')
  await app.page.eval(openFlexible)
  await app.click(`${CATEGORY} [data-flow-pick]`)
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-detail]') !== null`, 'the panel')
  expect(await app.exists('[data-flow-sheet]')).toBe(false)
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-chart-caption]') !== null`, 'chart')
  expect(await app.exists('[data-flow-panel] [data-flow-feed]')).toBe(true)
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-flow-panel]') === null`, 'the panel closed')
})

test('a category row opens a bottom sheet at 390', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 390 })
  await app.waitFor(ready, 'the page')
  await app.page.eval(openFlexible)
  await app.click(`${CATEGORY} [data-flow-pick]`)
  await app.waitFor(`return document.querySelector('[data-flow-sheet] [data-flow-detail]') !== null`, 'the sheet')
  expect(await app.exists('[data-flow-panel]')).toBe(false)
})

test('the split of the income adds up, a part opens its group and the old sheet links still open', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-split-part]') !== null`, 'the split')
  const flow = await app.page.eval<{ income: number; parts: number }>(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const flow = await call('get_month_flow', { month: new Date().toISOString().slice(0, 7), basis: 'period' })
     const planned = (kind) => Number(flow.groups.find((group) => group.kind === kind).planned)
     return { income: planned('income'), parts: planned('fixed') + planned('put_aside') + planned('flexible') }`,
  )
  expect(Math.abs(flow.income - flow.parts)).toBeLessThan(1)
  expect(await app.exists('[data-flow-group="put_aside"][data-open]')).toBe(false)
  await app.click('[data-split-part="put_aside"]')
  await app.waitFor(`return document.querySelector('[data-flow-group="put_aside"][data-open]') !== null`, 'the group')
  await app.page.eval(`await ${ROUTER}.push('/money?sheet=goals'); return true`)
  await app.waitFor(`return document.querySelector('[data-overlay="budget-goals"]') !== null`, 'the goals sheet')
})

async function setLevel(app: App, level: 'simple' | 'advanced') {
  await app.page.eval(`${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault({ ui_level: '${level}', business_module_off: ${level === 'simple'}, property_module_off: ${level === 'simple'} })
    return true`)
}

for (const simple of [false, true]) {
  test(`«Make auto-payment» opens the regular editor with the action's amount filled at the ${simple ? 'simple' : 'advanced'} level`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'en' })
    await setLevel(app, simple ? 'simple' : 'advanced')
    await app.at('/money', { width: 1280 })
    await app.waitFor(
      `return document.querySelector('[data-todo="recurring_unautomated"]') !== null`,
      'the recurring action',
    )
    const amount = await app.page.eval<string>(
      `const { call } = await import('/src/shared/api/ipc.ts')
       const month = new Date().toISOString().slice(0, 7)
       const list = await call('get_budget_actions', { month, basis: 'period' })
       return String(Math.abs(Number(list.find((entry) => entry.code === 'recurring_unautomated').amount)))`,
    )
    await app.click('[data-todo="recurring_unautomated"] [data-todo-primary]')
    await app.waitFor(
      `return document.querySelector('[data-goal="regular"] [data-goal-kind]') !== null`,
      'the regular editor',
    )
    expect(await app.page.eval<string>(`return location.search`)).toContain('preset=')
    expect(Number(await app.value('#goal-regular-amount'))).toBe(Number(amount))
    expect(
      await app.page.eval<boolean>(
        `return document.querySelector('[data-goal="regular"] [data-category-strip] [aria-pressed="true"], [data-goal="regular"] [data-category-strip] [data-state="on"]') !== null`,
      ),
    ).toBe(true)
  })
}

test('a phone keeps one group open at a time, a desktop as many as asked', async ({ app }) => {
  const opened = `return [...document.querySelectorAll('[data-flow-group][data-open]')].map((group) => group.dataset.flowGroup)`
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 390 })
  await app.waitFor(ready, 'the page')
  expect(await app.page.eval<string[]>(opened)).toEqual([])
  await app.click('[data-flow-group="income"] [data-flow-toggle]')
  await app.click('[data-flow-group="flexible"] [data-flow-toggle]')
  await app.waitFor(`return document.querySelector('[data-flow-group="flexible"][data-open]') !== null`, 'flexible')
  expect(await app.page.eval<string[]>(opened)).toEqual(['flexible'])
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the page')
  expect(await app.page.eval<string[]>(opened)).toEqual(['flexible'])
  await app.click('[data-flow-group="income"] [data-flow-toggle]')
  await app.waitFor(`return document.querySelector('[data-flow-group="income"][data-open]') !== null`, 'income')
  expect(await app.page.eval<string[]>(opened)).toEqual(['income', 'flexible'])
})

test('with the row panel open no button of the flow overlaps and the page does not overflow', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the page')
  await app.page.eval(openFlexible)
  await app.click(`${CATEGORY} [data-flow-pick]`)
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-detail]') !== null`, 'the panel')
  expect(await app.page.eval<string[]>(OVERLAPS)).toEqual([])
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
})

const OVERLAPS = `const boxes = [...document.querySelectorAll('[data-bar]')].map((el) => [el.dataset.bar, el.getBoundingClientRect()])
  const out = []
  for (let first = 0; first < boxes.length; first++)
    for (let second = first + 1; second < boxes.length; second++) {
      const [nameA, a] = boxes[first]; const [nameB, b] = boxes[second]
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom && b.top < a.bottom) out.push(nameA + '/' + nameB)
    }
  return out`

test('«Автоматизации» open from «Платежи» at the advanced level, Budget stays active', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await setLevel(app, 'advanced')
  await app.at('/money/regular', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-regular-link="automations"]') !== null`, 'the link')
  expect(await app.exists('[data-sidebar="sidebar"] a[href="/automations"]')).toBe(false)
  await app.click('[data-regular-link="automations"]')
  await app.waitFor(`return location.pathname === '/automations'`, 'the automations page')
  await app.waitFor(`return document.querySelector('[data-mine-page]') !== null`, 'the list')
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-sidebar="sidebar"] [data-active="true"]')?.getAttribute('href') ?? ''`,
    ),
  ).toBe('/money')
})

for (const width of [1280, 390] as const) {
  test(`the plan, limits and goals buttons keep a finger-size target and overlap nothing at ${width}`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money', { width })
    await app.waitFor(ready, 'the page')
    expect(
      await app.page.eval<string[]>(`return [...document.querySelectorAll('[data-bar]')].map((el) => el.dataset.bar)`),
    ).toEqual(['plan', 'goals', 'limits'])
    if (width === 390)
      expect(
        await app.page.eval<number>(
          `return Math.min(...[...document.querySelectorAll('[data-bar], [data-flow-toggle], [data-split-part]')].map((el) => Math.round(el.getBoundingClientRect().height)))`,
        ),
      ).toBeGreaterThanOrEqual(40)
    expect(await app.page.eval<string[]>(OVERLAPS)).toEqual([])
    expect(
      await app.page.eval<boolean>(
        `return document.documentElement.scrollWidth <= document.documentElement.clientWidth`,
      ),
    ).toBe(true)
  })
}
