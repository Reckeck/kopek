import { expect, test, type App, type Width } from '../harness/app'
import { seedConversion } from '../harness/conversion-data'

// card-fx W3: the report «Конвертация», a view of «Операции».
/** The purchases by the exchange's card in the mock's year (a refund is not one): all in baht, all measured. */
const CARD_PURCHASES = 4
const READY = `return document.querySelector('[data-conversion-operations]') !== null`

async function open(app: App, width: Width, query = '') {
  await app.unlock({ locale: 'ru' })
  const seed = await seedConversion(app)
  await app.at(`/money/operations?view=conversion${query}`, { width })
  await app.waitFor(READY, 'the report')
  await app.waitFor(`return document.querySelector('[data-conversion-row]') !== null`, 'the rows')
  return seed
}

/** A screenshot with `selector` scrolled to the top of the window (a phone shows one block at a time). */
async function shotAt(app: App, selector: string, name: string) {
  await app.page.eval(
    `document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'start' }); return true`,
  )
  await app.screenshot(name)
}

/** The first number of a text, as written in the app's locale (`1 200,5 THB` → 1200.5). */
const numberIn = (text: string) => {
  const found = /\d[\d\s  ]*(?:[.,]\d+)?/.exec(text)
  return found ? Number(found[0].replace(/[\s  ]/g, '').replace(',', '.')) : Number.NaN
}

/** The report's block of a currency: its loss as shown with the word before it, and the rows of that currency. */
async function currencyFigures(app: App, code: string) {
  return app.page.eval<{ loss: string; word: string; rows: Array<{ text: string; status: string }> }>(
    `const block = document.querySelector('[data-conversion-currency="${code}"]')
     const loss = block.querySelector('[data-conversion-loss]')
     const rows = [...document.querySelectorAll('[data-conversion-row][data-price-currency="${code}"]')]
       .map((item) => ({ text: item.querySelector('[data-conversion-row-note]').textContent.replace(/\\s+/g, ' ').trim(), status: item.dataset.conversionStatus }))
     return { loss: loss.textContent.replace(/\\s+/g, ' ').trim(), word: loss.previousElementSibling.textContent.trim(), rows }`,
  )
}

for (const width of [1280, 390] as const) {
  test(`${width}: the answer, the blocks per currency, the rows and the notes`, async ({ app }) => {
    await open(app, width)
    expect(await app.text('[data-conversion-headline]')).toContain('Потеряно на конвертации')
    expect(await app.text('[data-conversion-headline]')).toContain('после кэшбэка')
    expect(await app.text('[data-conversion-base]')).toContain('USD')
    expect(await app.page.eval<number>(`return document.querySelectorAll('[data-conversion-currency]').length`)).toBe(3)
    expect(await app.page.eval<number>(`return document.querySelectorAll('[data-conversion-row]').length`)).toBe(
      5 + CARD_PURCHASES,
    )
    const notes = await app.page.eval<string[]>(
      `return [...document.querySelectorAll('[data-conversion-note]')].map((item) => item.dataset.conversionNote)`,
    )
    expect(notes).toEqual(expect.arrayContaining(['estimated', 'noRate', 'apart']))
    expect(await app.text('[data-conversion-note="estimated"]')).toContain('поправьте списание')
    await app.screenshot(`cfr-report-${width}`)
    await shotAt(app, '[data-conversion-notes]', `cfr-notes-${width}`)
    await shotAt(app, '[data-conversion-operations]', `cfr-rows-${width}`)
  })

  test(`${width}: the totals of a currency equal the sum of its rows`, async ({ app }) => {
    await open(app, width)
    const figures = await currencyFigures(app, 'thb')
    const signed = figures.rows
      .filter((row) => row.status === 'measured')
      .reduce((sum, row) => sum + (row.text.startsWith('Выгода') ? -1 : 1) * numberIn(row.text), 0)
    const shown = numberIn(figures.loss) * (figures.word.startsWith('Выгода') ? -1 : 1)
    const purchases = Array.from({ length: CARD_PURCHASES }, () => 'measured')
    expect(figures.rows.map((row) => row.status).sort()).toEqual(['estimated', 'measured', 'measured', ...purchases])
    // The rows show rounded sums; the block rounds the sum of the exact ones.
    expect(Math.abs(shown - signed)).toBeLessThan(0.02)
    expect(figures.rows.some((row) => row.text.startsWith('Выгода'))).toBe(true)
  })

  test(`${width}: a tap on a payment opens its card`, async ({ app }) => {
    await open(app, width)
    await app.page.eval(
      `document.querySelector('[data-conversion-row][data-conversion-status="measured"] [data-tx-open]').click(); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-tx-card-cost]') !== null`, 'the card')
    expect(await app.exists('[data-cost-report-link]')).toBe(true)
    await app.screenshot(`cfr-card-${width}`)
  })

  test(`${width}: a card purchase has its row among the payments and opens the card of its operation`, async ({
    app,
  }) => {
    await open(app, width)
    const row = '[data-conversion-row][data-tx-id="card:mock-1"]'
    expect(await app.text(`${row} [data-purchase-title]`)).toBe('Invented Cafe')
    expect(await app.text(`${row} [data-purchase-price]`)).toMatch(/1\s?200/)
    expect(await app.text(`${row} [data-conversion-row-note]`)).toMatch(/%/)
    await app.click(`${row} [data-purchase-open]`)
    await app.waitFor(`return document.querySelector('[data-crypto-op-card="card:mock-1"]') !== null`, 'the card')
    await app.screenshot(`cfr-purchase-card-${width}`)
    await app.page.eval(`history.back(); return true`)
    await app.waitFor(`return document.querySelector('[data-crypto-op-card]') === null`, 'the card to close')
    expect(await app.page.eval<string>(`return location.search`)).toContain('view=conversion')
    expect(await app.exists(row)).toBe(true)
  })

  test(`${width}: the empty period and a link with a period`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await seedConversion(app)
    await app.at('/money/operations?view=conversion&months=2020-01..2020-02', { width })
    await app.waitFor(
      `return document.querySelector('[data-conversion-report] [data-empty-state], [data-conversion-report] [data-slot="empty"]') !== null`,
      'the empty state',
    )
    expect(await app.text('[data-conversion-report]')).toContain('За этот период оплат в другой валюте нет')
    expect(await app.exists('[data-conversion-headline]')).toBe(false)
    await app.screenshot(`cfr-empty-${width}`)
    const month = await app.page.eval<string>(`return new Date().toISOString().slice(0, 7)`)
    await app.at(`/money/operations?view=conversion&months=${month}..${month}`, { width })
    await app.waitFor(`return document.querySelector('[data-conversion-headline]') !== null`, 'the month report')
    expect(await app.page.eval<number>(`return document.querySelectorAll('[data-conversion-row]').length`)).toBe(5)
  })

  test(`${width}: the card links to the month and the settings link to the account`, async ({ app }) => {
    const { bybit } = await open(app, width)
    await app.page.eval(
      `document.querySelector('[data-conversion-row][data-conversion-status="measured"] [data-tx-open]').click(); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-cost-report-link]') !== null`, 'the link')
    await app.click('[data-cost-report-link]')
    await app.waitFor(
      `return location.search.includes('months=') && !location.search.includes('open=')`,
      'the month report',
    )
    await app.waitFor(`return document.querySelector('[data-conversion-row]') !== null`, 'the rows')
    await app.at(`/stores/${bybit}`, { width })
    await app.waitFor(`return document.querySelector('[data-foreign-spend-report]') !== null`, 'the settings link')
    await app.page.eval(
      `document.querySelector('[data-foreign-spend-report]').scrollIntoView({ block: 'center' }); return true`,
    )
    await app.screenshot(`cfr-settings-link-${width}`)
    await app.click('[data-foreign-spend-report]')
    await app.waitFor(`return location.search.includes('account=${bybit}')`, 'the account in the address')
    await app.waitFor(
      `return document.querySelectorAll('[data-conversion-row]').length === 4`,
      'the rows of the account',
    )
  })
}

// The filter flow reads on its own.
for (const width of [1280, 390] as const) {
  test(`${width}: a tap on an account narrows the report to it`, async ({ app }) => {
    const { travel } = await open(app, width)
    await app.waitFor(`return document.querySelector('[data-conversion-account]') !== null`, 'the accounts')
    expect(await app.page.eval<number>(`return document.querySelectorAll('[data-conversion-account]').length`)).toBe(3)
    await shotAt(app, '[data-conversion-accounts]', `cfr-accounts-${width}`)
    await app.page.eval(
      `document.querySelector('[data-conversion-account][data-store-id="${travel}"] button').click(); return true`,
    )
    await app.waitFor(
      `return document.querySelectorAll('[data-conversion-row]').length === 1 && document.querySelectorAll('[data-conversion-currency]').length === 1`,
      'one account',
    )
    expect(await app.text('[data-conversion-account-filter]')).toContain('Travel Card')
    expect(await app.page.eval<string>(`return location.search`)).toContain(`account=${travel}`)
    expect(await app.exists('[data-conversion-base]')).toBe(false)
    await app.screenshot(`cfr-filtered-${width}`)
  })
}
