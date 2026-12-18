// Budget rework, W3: «Месяц» is one flow of money. A group opens in place, a row opens its detail in the page's panel
// with the operations the core summed, an operation opens its card in the same panel; the pace and «Куда делись»
// pages are gone and nothing links to them.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const MONTH = `new Date().toISOString().slice(0, 7)`
const ready = `return document.querySelector('[data-month-blocks] [data-month-block="mandatory"]') !== null`
const ROW = '[data-flow-group="flexible"] [data-flow-row^="category:"]'

test('the blocks read top to bottom and a group opens into its rows in place', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(ready, 'the month')
  const blocks = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-month-block]')].map((block) => block.dataset.monthBlock)`,
  )
  expect(blocks.filter((block) => block !== 'savings')).toEqual(['hero', 'chart', 'optional', 'mandatory'])
  if (blocks.includes('savings')) expect(blocks.at(-1)).toBe('savings')
  expect(await app.text('[data-flow-group="flexible"] [data-flow-caption]')).toMatch(/\d/)
  // The deleted blocks and the interim head buttons are gone.
  for (const gone of ['[data-budget-hero]', '[data-budget-where]', '[data-budget-days]', '[data-budget-bar]'])
    expect(await app.exists(gone)).toBe(false)

  const path = await app.page.eval<string>(`return location.pathname`)
  // «Обязательные» shows its rows at once, no toggle.
  await app.waitFor(`return document.querySelector('[data-month-block="mandatory"] [data-flow-rows]') !== null`, 'rows')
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

test('«Обязательные» never scrolls sideways, on a phone or a desktop', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  for (const [width, height, touch] of [
    [360, 800, true],
    [390, 844, true],
    [1440, 900, false],
  ] as const) {
    await app.at('/money', { width: touch ? 390 : 1280 })
    await app.page.viewport(width, height, touch)
    await app.waitFor(ready, 'the month')
    await app.waitFor(`return document.documentElement.clientWidth === ${width}`, 'the width')
    const sizes = await app.page.eval<{ page: number[]; inner: string[] }>(
      `const root = document.documentElement
       const block = document.querySelector('[data-month-block="mandatory"]')
       const inner = [...block.querySelectorAll('*')]
         .filter((el) => el.scrollWidth > el.clientWidth + 1 && !['visible', 'clip'].includes(getComputedStyle(el).overflowX))
         .map((el) => el.tagName + ' ' + el.className + ' ' + el.scrollWidth + '>' + el.clientWidth)
       return { page: [root.scrollWidth, root.clientWidth, block.scrollWidth, block.clientWidth], inner }`,
    )
    expect(sizes.page[0]).toBeLessThanOrEqual(sizes.page[1])
    expect(sizes.page[2]).toBeLessThanOrEqual(sizes.page[3])
    expect(sizes.inner).toEqual([])
  }
})

const PAYMENT_ROW = '[data-month-block="mandatory"] [data-flow-row^="automation:"] [data-flow-pick]'
// The mock has no settable clock, so the page's own one is moved to noon on the 10th of the running month: payments
// are ahead whatever day the test runs on (the last day of a month has none). Every active payment then comes daily.
const FAKE_CLOCK = `const RealDate = Date
  const now = new RealDate()
  const shift = new RealDate(now.getFullYear(), now.getMonth(), 10, 12).getTime() - now.getTime()
  class ShiftedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(RealDate.now() + shift)
      else super(...args)
    }
    static now() { return RealDate.now() + shift }
  }
  window.RealDate = RealDate
  window.Date = ShiftedDate
  return true`
const REAL_CLOCK = `window.Date = window.RealDate ?? Date; return true`
const DAILY = `const { automations } = await import('/src/shared/api/mock/planning/state.ts')
  for (const automation of automations) if (automation.active) automation.schedule = { every_n_days: { days: 1 } }
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return true`
const MONTH_AT = '/money'
const overflow = `const root = document.documentElement; return [root.scrollWidth, root.clientWidth]`

test('a mandatory payment opens its editor on «Месяц»: the panel on a desktop, a sheet on a phone (D11)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at(MONTH_AT, { width: 1280 })
  await app.page.viewport(1440, 900, false)
  await app.waitFor(`return document.documentElement.clientWidth === 1440`, 'the width')
  await app.page.eval(FAKE_CLOCK)
  expect(await app.page.eval<number>(`return new Date().getDate()`)).toBe(10)
  await app.page.eval(DAILY)
  await app.waitFor(`return document.querySelector('${PAYMENT_ROW}') !== null`, 'a payment row')
  await app.click(PAYMENT_ROW)
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-panel] [data-goal="regular"]') !== null`,
    'the panel',
  )
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money')
  expect(await app.page.eval<string>(`return location.search`)).toContain('edit=')
  const [desktopScroll, desktopClient] = await app.page.eval<number[]>(overflow)
  expect(desktopScroll).toBeLessThanOrEqual(desktopClient)
  await app.click('[data-detail-panel-close]')
  await app.waitFor(`return document.querySelector('[data-automation-editor-panel]') === null`, 'closed')
  expect(await app.page.eval<string>(`return location.pathname + location.search`)).toBe(MONTH_AT)
  expect(await app.exists('[data-month-block="mandatory"]')).toBe(true)

  await app.click('[data-mandatory-new]')
  await app.waitFor(
    `return document.querySelector('[data-automation-editor-panel] [data-goal="regular"]') !== null`,
    'a new one',
  )
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money')

  for (const [width, height] of [
    [360, 800],
    [390, 844],
  ] as const) {
    await app.at(MONTH_AT, { width: 390 })
    await app.page.viewport(width, height, true)
    await app.waitFor(`return document.documentElement.clientWidth === ${width}`, 'the width')
    await app.waitFor(`return document.querySelector('${PAYMENT_ROW}') !== null`, 'a payment row')
    await app.click(PAYMENT_ROW)
    await app.waitFor(
      `return document.querySelector('[data-automation-editor-sheet] [data-goal="regular"]') !== null`,
      'the sheet',
    )
    expect(await app.page.eval<string>(`return location.pathname`)).toBe('/money')
    const [scroll, client] = await app.page.eval<number[]>(overflow)
    expect(scroll).toBeLessThanOrEqual(client)
    await app.click('[data-automation-editor-close]')
    await app.waitFor(`return document.querySelector('[data-automation-editor-sheet]') === null`, 'the sheet closed')
    expect(await app.page.eval<string>(`return location.pathname + location.search`)).toBe(MONTH_AT)
  }
  await app.page.eval(REAL_CLOCK)
})
