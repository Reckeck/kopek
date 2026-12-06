// Budget rework, W3: «Месяц» is one flow of money. A group opens in place, a row opens its detail in the page's panel
// with the operations the core summed, an operation opens its card in the same panel; the pace and «Куда делись»
// pages are gone and nothing links to them.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const MONTH = `new Date().toISOString().slice(0, 7)`
const ready = `return document.querySelector('[data-month-flow] [data-flow-group="other"]') !== null`
const ROW = '[data-flow-group="flexible"] [data-flow-row^="category:"]'

test('the five groups read «actual of planned» and the income opens into its rows in place', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the flow')
  expect(
    await app.page.eval<string[]>(
      `return [...document.querySelectorAll('[data-flow-group]')].map((group) => group.dataset.flowGroup)`,
    ),
  ).toEqual(['income', 'fixed', 'put_aside', 'flexible', 'other'])
  expect(await app.text('[data-flow-group="income"] [data-flow-caption]')).toMatch(/получено .+ из .+/)
  expect(await app.text('[data-flow-group="flexible"] [data-flow-caption]')).toMatch(/потрачено .+ из .+/)
  // The deleted blocks and the interim head buttons are gone.
  for (const gone of ['[data-budget-hero]', '[data-budget-where]', '[data-budget-days]', '[data-budget-bar]'])
    expect(await app.exists(gone)).toBe(false)

  const path = await app.page.eval<string>(`return location.pathname`)
  await app.click('[data-flow-group="income"] [data-flow-toggle]')
  await app.waitFor(`return document.querySelector('[data-flow-group="income"] [data-flow-row]') !== null`, 'rows')
  expect(await app.page.eval<string>(`return location.pathname`)).toBe(path)
  // What is still expected carries its state in words.
  const ahead = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-flow-row][data-flow-status="ahead"] [data-flow-state]')].map((el) => el.textContent)`,
  )
  for (const text of ahead) expect(text).toContain('ожидается')
})

test('a row opens its panel: the feed is exactly its operations, an operation opens its card there and closes back', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW}') !== null`, 'the flexible rows')
  const key = await app.page.eval<string>(
    `${CALL} const flow = await call('get_month_flow', { month: ${MONTH}, basis: 'period' })
     return flow.groups.find((group) => group.kind === 'flexible').rows.find((row) => row.tx_ids.length > 0).key`,
  )
  const count = await app.page.eval<number>(
    `${CALL} const flow = await call('get_month_flow', { month: ${MONTH}, basis: 'period' })
     return flow.groups.flatMap((group) => group.rows).find((row) => row.key === ${JSON.stringify(key)}).tx_ids.length`,
  )
  await app.click(`[data-flow-row="${key}"] [data-flow-pick]`)
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-key="${key}"]') !== null`, 'the panel')
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-chart-now]') !== null`, 'the chart')
  await app.waitFor(`return document.querySelector('[data-flow-feed] [data-feed-row]') !== null`, 'the feed')
  const total = Number((await app.text('[data-flow-feed] [data-feed-count]')).replace(/[^\d]/g, ''))
  expect(total).toBe(count)
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money')

  await app.click('[data-flow-feed] [data-tx-open]')
  await app.waitFor(
    `return document.querySelector('[data-detail-panel][data-overlay="tx-card"]') !== null`,
    'the card in the panel',
  )
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-detail-panel]').length`)).toBe(1)
  await app.click('[data-tx-card-close]')
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-key="${key}"]') !== null`, 'back')
})

test('«Все гибкие траты» shows the whole group against the usual month', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-flow-row="flexible"]') !== null`, 'the whole-group row')
  await app.click('[data-flow-row="flexible"] [data-flow-pick]')
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-key="flexible"]') !== null`, 'panel')
  await app.waitFor(`return document.querySelector('[data-flow-panel] [data-flow-chart-caption]') !== null`, 'chart')
  expect(await app.text('[data-flow-chart-caption]')).toMatch(/По периоду/)
})

test('the pace and «Куда делись» pages are gone and Home leads to the month', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-home-tile="today"]') !== null`, 'Home')
  const links = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('a[href]')].map((link) => link.getAttribute('href')).filter((href) => /money\\/(pace|where)/.test(href))`,
  )
  expect(links).toEqual([])
  const names = await app.page.eval<string[]>(
    `return document.querySelector('#app').__vue_app__.config.globalProperties.$router.getRoutes().map((route) => String(route.name))`,
  )
  expect(names).not.toContain('money-pace')
  expect(names).not.toContain('money-where')
  await app.click('[data-home-tile="today"] [data-home-tile-link], [data-home-tile-link]')
  await app.waitFor(`return location.pathname === '/money'`, 'the month')
})

test('«Обязательный платёж» is on for a new expense, saved off when switched, absent for an income', async ({
  app,
}) => {
  const PANEL = '[data-goal="regular"]'
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=regular', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} #goal-regular-mandatory') !== null`, 'the switch')
  expect(await app.page.eval<string>(`return document.querySelector('#goal-regular-mandatory').dataset.state`)).toBe(
    'checked',
  )
  await app.type('#goal-regular-amount', '77')
  await app.click(`${PANEL} [data-category-strip] button`)
  await app.click('#goal-regular-mandatory')
  const name = await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-name]').placeholder`)
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} return (await call('list_automations')).some((item) => item.name === ${JSON.stringify(name)} && item.mandatory === false)`,
    'the repeat saved as not mandatory',
  )
  await app.at('/automations?new=regular', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-kind]') !== null`, 'the form again')
  await app.page.eval(
    `document.querySelector('${PANEL} [data-kind="topup"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); document.querySelector('${PANEL} [data-kind="topup"]').click(); return true`,
  )
  await app.waitFor(`return document.querySelector('#goal-regular-mandatory') === null`, 'no switch for an income')
})
