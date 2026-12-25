import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

// «Месяц» (budget v2): the hero, the chart and the blocks; the to-do moved to «Итоги», so its actions are driven there.
const ROUTER = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`
const WIDTHS = [1280, 390] as const
const ready = `return document.querySelector('[data-month-block="hero"]') !== null && document.querySelector('[data-flow-group="flexible"]') !== null`
const CATEGORY = '[data-flow-group="flexible"] [data-flow-row^="category:"]'
const NO_SIDEWAYS = `return document.documentElement.scrollWidth <= document.documentElement.clientWidth`
const TODO_READY = `return document.querySelector('[data-review-todo] [data-todo]') !== null`

for (const width of WIDTHS) {
  test(`the plan and the limits open from the month at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money', { width })
    await app.waitFor(ready, 'the page')
    for (const [bar, overlay] of [
      ['limits', 'budget-limits'],
      ['plan', 'budget-plan'],
    ] as const) {
      await app.click(`[data-bar="${bar}"]`)
      await app.waitFor(`return document.querySelector('[data-overlay="${overlay}"]') !== null`, `the ${bar} sheet`)
      await app.press('Escape')
      await app.waitFor(
        `return document.querySelector('[data-overlay="${overlay}"]') === null`,
        `the ${bar} sheet closed`,
      )
    }
    expect(await app.page.eval<boolean>(NO_SIDEWAYS)).toBe(true)
  })

  // The pages of «Бюджет» (budget v2, D1): sub-items of the sidebar's «Бюджет» on a desktop and no row in the content;
  // one tab row over the page on a phone, where the top bar names the section.
  test(`the «Review» tab opens the review of the same month at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money?month=2026-11', { width })
    await app.waitFor(ready, 'the page')
    const phone = width === 390
    const pages = phone ? '[data-budget-tabs] [role="tab"]' : '[data-section-pages] [data-section-page]'
    expect(await app.page.eval<number>(`return document.querySelectorAll(${JSON.stringify(pages)}).length`)).toBe(4)
    expect(await app.exists('[data-budget-tabs]')).toBe(phone)
    if (phone) {
      expect(await app.text('header h1')).toBe('Budget')
      await app.page.eval(
        `document.querySelector('[data-budget-tabs] [role="tab"][id$="-trigger-money-review"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return true`,
      )
    } else {
      expect(
        await app.page.eval<string[]>(
          `return [...document.querySelectorAll('[data-section-pages] [data-section-page]')].map((page) => page.dataset.sectionPage)`,
        ),
      ).toEqual(['money', 'money-operations', 'money-upcoming', 'money-review'])
      await app.click('[data-section-page="money-review"]')
    }
    await app.waitFor(`return location.pathname === '/money/review'`, 'the review')
    expect(await app.page.eval<string>(`return location.search`)).toContain('month=2026-11')
    await app.waitFor(`return document.querySelector('[data-review-head]') !== null`, 'the review page')
    expect(await app.exists('[data-budget-tabs]')).toBe(phone)
    // One row of tabs at most.
    expect(await app.page.eval<number>(`return document.querySelectorAll('main [role="tablist"]').length`)).toBe(
      phone ? 1 : 0,
    )
    if (!phone) expect(await app.exists('[data-section-page="money-review"][aria-current="page"]')).toBe(true)
    expect(await app.page.eval<boolean>(NO_SIDEWAYS)).toBe(true)
  })

  test(`the page does not overflow sideways and the category names are whole at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money', { width })
    await app.waitFor(ready, 'the page')
    await app.waitFor(`return document.querySelector('${CATEGORY}') !== null`, 'the category rows')
    expect(await app.page.eval<boolean>(NO_SIDEWAYS)).toBe(true)
    const cut = await app.page.eval<string[]>(
      `return [...document.querySelectorAll('[data-flow-name]')].filter((name) => name.scrollWidth > name.clientWidth + 1).map((name) => name.textContent)`,
    )
    expect(cut).toEqual([])
  })
}

test('an action button on «Итоги» opens the limits sheet on its category and a dismissal hides the action', async ({
  app,
}) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money/review')
  await app.waitFor(TODO_READY, 'an action')
  expect(await app.exists('[data-budget-todo]')).toBe(true)
  const code = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-review-todo] [data-todo]')].find((row) => ['overspent', 'forecast_over', 'growing_unlimited'].includes(row.dataset.todo))?.dataset.todo ?? ''`,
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

test('«Месяц» has no to-do block: it moved to «Итоги»', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the page')
  expect(await app.exists('[data-budget-todo]')).toBe(false)
  expect(await app.exists('[data-todo]')).toBe(false)
})

test('a category row opens the panel with the chart and the feed, Escape closes it at 1280', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the page')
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
  await app.click(`${CATEGORY} [data-flow-pick]`)
  await app.waitFor(`return document.querySelector('[data-flow-sheet] [data-flow-detail]') !== null`, 'the sheet')
  expect(await app.exists('[data-flow-panel]')).toBe(false)
  expect(await app.page.eval<boolean>(NO_SIDEWAYS)).toBe(true)
})

test('the blocks open their groups at once and the old sheet links still open', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 390 })
  await app.waitFor(ready, 'the page')
  // No toggles any more: «Необязательные» and «Обязательные» show their rows, the hero and the chart sit above them.
  expect(await app.exists('[data-flow-toggle]')).toBe(false)
  expect(await app.exists('[data-flow-group="flexible"][data-open]')).toBe(true)
  expect(await app.exists('[data-flow-group="fixed"][data-open]')).toBe(true)
  expect(await app.exists('[data-month-hero] [data-hero-figure]')).toBe(true)
  await app.page.eval(`await ${ROUTER}.push('/money?sheet=goals'); return true`)
  await app.waitFor(`return document.querySelector('[data-overlay="budget-goals"]') !== null`, 'the goals sheet')
  expect(await app.page.eval<boolean>(NO_SIDEWAYS)).toBe(true)
})

async function setLevel(app: App, level: 'simple' | 'advanced') {
  await app.page.eval(`${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault({ ui_level: '${level}', business_module_off: ${level === 'simple'}, property_module_off: ${level === 'simple'} })
    return true`)
}

for (const simple of [false, true]) {
  test(`«Make auto-payment» on «Итоги» opens the regular editor with the action's amount filled at the ${simple ? 'simple' : 'advanced'} level`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'en' })
    await setLevel(app, simple ? 'simple' : 'advanced')
    await app.at('/money/review', { width: 1280 })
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
    expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money')
    expect(await app.page.eval<string>(`return location.search`)).toContain('preset=')
    expect(Number(await app.value('#goal-regular-amount'))).toBe(Number(amount))
    expect(
      await app.page.eval<boolean>(
        `return document.querySelector('[data-goal="regular"] [data-category-strip] [aria-pressed="true"], [data-goal="regular"] [data-category-strip] [data-state="on"]') !== null`,
      ),
    ).toBe(true)
  })
}

test('with the row panel open no button of the month overlaps and the page does not overflow', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the page')
  await app.click(`${CATEGORY} [data-flow-pick]`)
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-detail]') !== null`, 'the panel')
  expect(await app.page.eval<string[]>(OVERLAPS)).toEqual([])
  expect(await app.page.eval<boolean>(NO_SIDEWAYS)).toBe(true)
})

const OVERLAPS = `const boxes = [...document.querySelectorAll('[data-bar]')].map((el) => [el.dataset.bar, el.getBoundingClientRect()])
  const out = []
  for (let first = 0; first < boxes.length; first++)
    for (let second = first + 1; second < boxes.length; second++) {
      const [nameA, a] = boxes[first]; const [nameB, b] = boxes[second]
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom && b.top < a.bottom) out.push(nameA + '/' + nameB)
    }
  return out`

test('«Автоматизации» open from «Месяц» at the advanced level, Budget stays active', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await setLevel(app, 'advanced')
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-mandatory-automations]') !== null`, 'the link')
  expect(await app.exists('[data-sidebar="sidebar"] a[href="/automations"]')).toBe(false)
  await app.click('[data-mandatory-automations]')
  await app.waitFor(`return location.pathname === '/automations'`, 'the automations page')
  await app.waitFor(`return document.querySelector('[data-mine-page]') !== null`, 'the list')
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-sidebar="sidebar"] [data-active="true"]')?.getAttribute('href') ?? ''`,
    ),
  ).toBe('/money')
})

for (const width of [1280, 390] as const) {
  test(`the plan and limits buttons keep a finger-size target and overlap nothing at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money', { width })
    await app.waitFor(ready, 'the page')
    expect(
      await app.page.eval<string[]>(`return [...document.querySelectorAll('[data-bar]')].map((el) => el.dataset.bar)`),
    ).toEqual(['plan', 'limits'])
    if (width === 390)
      expect(
        await app.page.eval<number>(
          `return Math.min(...[...document.querySelectorAll('[data-bar], [data-flow-pick]')].map((el) => Math.round(el.getBoundingClientRect().height)))`,
        ),
      ).toBeGreaterThanOrEqual(40)
    expect(await app.page.eval<string[]>(OVERLAPS)).toEqual([])
    expect(await app.page.eval<boolean>(NO_SIDEWAYS)).toBe(true)
  })
}
