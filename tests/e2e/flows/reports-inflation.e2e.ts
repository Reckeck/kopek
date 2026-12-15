import { afterAll } from 'vitest'

import { type App, connect, expect, test } from '../harness/app'
import { URL_OF } from '../harness/in-page'

// purchase-items W3.8: «Моя инфляция», the first part of the report «Инфляция». The mock's demo year has five products
// with a price history in roubles and «Сахар» without a quantity.
const FIGURE = '[data-personal-figure]'
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

const setLevel = (app: App, level: 'simple' | 'advanced') =>
  app.page.eval(`${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault({ ui_level: '${level}' })
    return true`)

afterAll(async () => {
  const app = await connect()
  try {
    await setLevel(app, 'advanced')
  } finally {
    await app.close()
  }
})

const fits = (app: App) =>
  app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`)
const openFigure = async (app: App) => {
  await app.waitFor(`return document.querySelector('${FIGURE}') !== null`, 'the figure')
}

const pickCurrency = async (app: App, code: string, shot?: string) => {
  await app.click('[data-personal-currency] button')
  await app.waitFor(`return document.querySelectorAll('[role="option"]').length === 2`, 'both currencies')
  if (shot) await app.screenshot(shot)
  await app.clickText('[role="option"]', code)
}

for (const [width, theme] of [
  [390, 'light'],
  [390, 'dark'],
  [1280, 'light'],
  [1280, 'dark'],
] as const) {
  test(`the figure with its span, the official one, what moved and what is left out: ${width} ${theme}`, async ({
    app,
  }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width, theme })
    await app.at('/money/reports/inflation', { width, theme })
    await openFigure(app)
    expect(await app.text('[data-personal-change]')).toMatch(/^[+−-]\d+,\d\s%$/)
    expect(await app.text('[data-personal-span]')).toMatch(/^за \d+ месяц\S*, с \S+( \d{4})? по \S+( \d{4})?$/)
    expect(await app.text('[data-personal-covered]')).toMatch(/^по 5 товарам, \d+\s% трат на записанные товары$/)
    expect(await app.text('[data-personal-official]')).toMatch(/Официальная за год/)
    expect(await app.text('[data-personal-movers="risen"]')).toMatch(/Кофе в зёрнах.*→.*\+\d+,\d\s%/)
    expect(await app.text('[data-personal-movers="fallen"]')).toMatch(/Рис басмати.*→.*−\d+,\d\s%/)
    expect(await app.text('[data-personal-reason="no_quantity"]')).toMatch(/Сахар/)
    const rows = await app.page.eval<number[]>(
      `return [...document.querySelectorAll('[data-personal-mover], [data-personal-left-row]')].map((row) => row.getBoundingClientRect().height)`,
    )
    for (const height of rows) expect(height).toBeGreaterThanOrEqual(40)
    expect(await fits(app)).toBe(true)
    // The screen keeps the place it was left at.
    await app.page.eval(
      `document.querySelector('[data-reports-head]').scrollIntoView({ block: 'center' }); return true`,
    )
    await app.screenshot(`inflation-report-${width}-${theme}`)
    await app.page.eval(
      `document.querySelector('[data-personal-movers="risen"]').scrollIntoView({ block: 'start' }); return true`,
    )
    await app.screenshot(`inflation-movers-${width}-${theme}`)
  })
}

test('it fits 360 px, and a row opens the product', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/reports/inflation', { width: 390 })
  await app.page.viewport(360, 740, true)
  await openFigure(app)
  expect(await fits(app)).toBe(true)
  await app.screenshot('inflation-report-360')
  await app.clickText('[data-personal-mover]', 'Кофе в зёрнах')
  await app.waitFor(
    `return /Кофе в зёрнах/.test(document.querySelector('[data-product-card]')?.textContent ?? '')`,
    'the product',
  )
})

test('the simple level has the report without the capital, and its address waits for the products', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await setLevel(app, 'simple')
  await app.at('/', { width: 1280 })
  await app.page.eval(`${URL_OF}
    const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
    queryClient.removeQueries({ queryKey: ['products'] })
    window.__mockLatency = 1500; return true`)
  try {
    await app.at('/money/reports/inflation', { width: 1280 })
    await app.waitFor(`return document.querySelector('[data-reports-heading]') !== null`, 'the head')
    expect(await app.exists(FIGURE)).toBe(false)
    expect(await app.text('[data-reports-heading]')).toMatch(/Инфляция/)
    expect(await app.exists('[data-report-flow]')).toBe(false)
  } finally {
    await app.page.eval(`window.__mockLatency = undefined; return true`)
  }
  await openFigure(app)
  expect(await app.exists('[data-report-capital]')).toBe(false)
  await app.click('[data-reports-kind]')
  await app.waitFor(`return document.querySelector('[data-overlay="option-picker"]') !== null`, 'the reports')
  expect(await app.text('[data-overlay="option-picker"]')).toMatch(/Инфляция/)
  await app.press('Escape')
  await setLevel(app, 'advanced')
  await app.waitFor(`return document.querySelector('[data-report-capital]') !== null`, 'the capital part')
})

test('a month without purchases says what is needed and starts with one', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/reports/inflation?month=2020-01', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-personal-empty]') !== null`, 'the empty state')
  expect(await app.text('[data-personal-ready]')).toBe('Готово товаров: 0 из 3')
  await app.click('[data-personal-first]')
  await app.waitFor(`return document.querySelector('[data-overlay="quick-add"]') !== null`, 'a new expense')
  await app.page.eval(
    `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
  )
})

test('another currency has its own answer: two baht products are not enough', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    const ids = []
    for (const name of ['Том-ям', 'Манго']) ids.push((await call('create_product', { input: { name } })).id)
    const store = (await call('list_stores')).find((entry) => entry.kind === 'cash')
    const now = new Date()
    for (const [back, prices] of [[3, [100, 50]], [1, [120, 40]]]) {
      const timestamp = new Date(now.getFullYear(), now.getMonth() - back, 10, 12).toISOString()
      await call('add_transaction', { input: { type: 'payment', store_id: store.id, amount: '1', fee: null, to: null, details: {},
        asset: { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null },
        common: { timestamp, comment: '', categories: ['groceries'], flow_id: null, contact_id: null, price_usd: null,
          fx_override: null, price: null, price_currency: null, receipt: { amount: '1000', currency: 'thb', estimated: false },
          items: prices.map((price, at) => ({ title: '', price: String(price), product_id: ids[at] })) } } })
    }
    ${URL_OF}
    const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
    queryClient.removeQueries({ queryKey: ['products'] })
    return true`)
  for (const [width, theme] of [
    [390, 'light'],
    [390, 'dark'],
    [1280, 'light'],
    [1280, 'dark'],
  ] as const) {
    await app.at('/', { width, theme })
    await app.at('/money/reports/inflation', { width, theme })
    await openFigure(app)
    await pickCurrency(app, 'THB', `inflation-currency-${width}-${theme}`)
    await app.waitFor(`return document.querySelector('[data-personal-empty]') !== null`, 'no figure in baht')
    expect(await app.text('[data-personal-ready]')).toBe('Готово товаров: 2 из 3')
    expect(await app.text('[data-personal-reason="outside_run"]')).toMatch(/Ждут других товаров.*Манго.*Том-ям/)
    expect(await fits(app)).toBe(true)
    await app.screenshot(`inflation-empty-${width}-${theme}`)
    await pickCurrency(app, 'RUB')
    await openFigure(app)
  }
})

test('a product counted without its oddly priced purchases says what to check; a tiny price keeps its digits', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390, theme: 'light' })
  await app.at('/money/reports/inflation', { width: 390, theme: 'light' })
  await openFigure(app)
  await app.page.eval(`${URL_OF}
    const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
    queryClient.setQueriesData({ queryKey: ['products', 'inflation'] }, (report) => ({
      ...report,
      currencies: report.currencies.map((entry) => {
        const [first, ...others] = entry.figure?.products ?? []
        if (!first) return entry
        const tiny = { ...first, unit: 'г', first_price: '0.00004', last_price: '0.000052', change_pct: '30' }
        return {
          ...entry,
          figure: { ...entry.figure, products: [tiny, ...others] },
          left_out: [...entry.left_out, { product_id: first.product_id, name: first.name, unit: 'г', archived: false,
            reason: 'suspect', lines: 2, counted: true }],
        }
      }),
    }))
    return true`)
  await app.waitFor(`return document.querySelector('[data-personal-reason="suspect_lines"]') !== null`, 'the reason')
  const reason = await app.text('[data-personal-reason="suspect_lines"]')
  expect(reason).toMatch(/Проверьте в покупке количество/)
  expect(reason).toMatch(/Пропущены 2 покупки, остальные учтены/)
  expect(await app.text('[data-personal-movers="risen"]')).toMatch(/0,00004 ?₽ → 0,000052 ?₽ \/ г/)
  expect(await fits(app)).toBe(true)
  await app.page.eval(
    `document.querySelector('[data-personal-left-out]').scrollIntoView({ block: 'center' }); return true`,
  )
  await app.screenshot('inflation-odd-price-390-light')
})
