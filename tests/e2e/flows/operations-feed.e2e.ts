// Budget rework, W1: one operations feed on every page — it grows in place, narrows by its own filters, and a row
// opens the operation card in the host page's panel (a sheet on a phone). Nothing navigates away.
import { expect, test } from '../harness/app'

const FEED = '[data-home-card="recent"]'
const ROWS = `document.querySelectorAll('${FEED} [data-feed-row]').length`

test('the feed on Home grows in place and opens the card in the page panel', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return ${ROWS} === 5`, 'five rows')
  expect(await app.exists(`${FEED} a[href*="money/operations"]`)).toBe(false)

  await app.click(`${FEED} [data-feed-more]`)
  await app.waitFor(`return ${ROWS} > 5`, 'more rows in place')
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/')

  await app.click(`${FEED} [data-tx-open]`)
  await app.waitFor(
    `return document.querySelector('[data-detail-panel][data-overlay="tx-card"]') !== null`,
    'the card in the panel',
  )
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-detail-panel]').length`)).toBe(1)
  expect(await app.exists('[role="dialog"]')).toBe(false)
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/')

  await app.click('[data-tx-card-close]')
  await app.waitFor(`return document.querySelector('[data-overlay="tx-card"]') === null`, 'the card closed')
  expect(await app.page.eval<number>(`return ${ROWS}`)).toBeGreaterThan(5)
})

test('the feed narrows by its own search and resets', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return ${ROWS} === 5`, 'five rows')
  await app.click(`${FEED} [data-feed-filter]`)
  await app.type(`${FEED} [data-feed-search]`, 'zzz-nothing-like-this')
  await app.waitFor(`return document.querySelector('${FEED} [data-feed-reset]') !== null`, 'nothing found')
  expect(await app.page.eval<string>(`return location.search`)).toBe('')
  await app.click(`${FEED} [data-feed-reset]`)
  await app.waitFor(`return ${ROWS} === 5`, 'the rows again')
})

test('on a phone the card is a sheet over the page', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  await app.waitFor(`return ${ROWS} > 0`, 'the rows')
  await app.click(`${FEED} [data-tx-open]`)
  await app.waitFor(`return document.querySelector('[role="dialog"] [data-entity-card^="tx:"]') !== null`, 'the sheet')
  expect(await app.exists('[data-detail-panel]')).toBe(false)
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/')
})

// W1b: the rows stand under their days, a day says what it came to.
test('the feed puts its rows under day headers with the day’s total', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return ${ROWS} === 5`, 'five rows')
  await app.waitFor(
    `return document.querySelector('${FEED} [data-feed-day] [data-feed-total]') !== null`,
    'a day total',
  )
  const head = await app.page.eval<{ first: string; headers: number; height: number }>(`
    const rows = document.querySelector('${FEED} [data-feed-rows]')
    const days = [...rows.querySelectorAll('[data-feed-day]')]
    return { first: rows.firstElementChild?.matches('[data-feed-day], [data-feed-month]') ? 'header' : 'row', headers: days.length, height: days[0].getBoundingClientRect().height }`)
  expect(head.first).toBe('header')
  expect(head.headers).toBeGreaterThan(0)
  expect(head.height).toBe(32)
  expect(await app.text(`${FEED} [data-feed-total]`)).toMatch(/[+−-]?\d/)
})

// Per-currency day totals stay on one line: the header keeps its height and the page never scrolls sideways.
for (const width of [360, 390, 1280] as const) {
  test(`day totals keep one line and no sideways scroll at ${width}px`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width })
    await app.waitFor(
      `return document.querySelector('${FEED} [data-feed-day] [data-feed-total]') !== null`,
      'a day total',
    )
    const fit = await app.page.eval<{ heights: number[]; wide: boolean; overflowing: number }>(`
      const heads = [...document.querySelectorAll('${FEED} [data-feed-day], ${FEED} [data-feed-month]')]
      return {
        heights: heads.map((head) => head.getBoundingClientRect().height),
        wide: document.documentElement.scrollWidth > window.innerWidth,
        overflowing: heads.filter((head) => head.scrollWidth > head.clientWidth).length }`)
    expect(fit.heights.every((height) => height === 32)).toBe(true)
    expect(fit.overflowing).toBe(0)
    expect(fit.wide).toBe(false)
  })
}

const CARD_ID = `document.querySelector('[data-entity-card^="tx:"]')?.dataset.entityCard`

// W1b: ‹ › in the card step through the rows of the list it was opened from.
test('‹ › and the arrow keys step through the feed’s operations in the page panel', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  await app.waitFor(`return ${ROWS} === 5`, 'five rows')
  await app.click(`${FEED} [data-tx-open]`)
  await app.waitFor(
    `return document.querySelector('[data-detail-panel] [data-tx-card-step]') !== null`,
    'the step control',
  )
  expect(await app.text('[data-tx-card-place]')).toBe('1 из 5')
  expect(await app.page.eval<boolean>(`return document.querySelector('[data-tx-card-previous]').disabled`)).toBe(true)
  const first = await app.page.eval<string>(`return ${CARD_ID}`)
  const depth = await app.page.eval<number>(`return history.length`)

  await app.click('[data-tx-card-next]')
  await app.waitFor(
    `return document.querySelector('[data-tx-card-place]')?.textContent.trim() === '2 из 5'`,
    'the second row',
  )
  expect(await app.page.eval<string>(`return ${CARD_ID}`)).not.toBe(first)

  await app.page.eval(`document.activeElement?.blur?.(); return true`)
  await app.press('ArrowRight')
  await app.waitFor(
    `return document.querySelector('[data-tx-card-place]')?.textContent.trim() === '3 из 5'`,
    '→ steps on',
  )
  await app.press('ArrowLeft')
  await app.press('ArrowLeft')
  await app.waitFor(`return ${CARD_ID} === ${JSON.stringify(first)}`, '← steps back to the first')
  // A step takes the card's place: Back still closes the card at once.
  expect(await app.page.eval<number>(`return history.length`)).toBe(depth)
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-detail-panel]').length`)).toBe(1)
  expect(await app.page.eval<string>(`return location.pathname`)).toBe('/')
})

test('on a phone the sheet steps with buttons a finger can hit', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 390 })
  await app.waitFor(`return ${ROWS} > 1`, 'the rows')
  await app.click(`${FEED} [data-tx-open]`)
  await app.waitFor(`return document.querySelector('[role="dialog"] [data-tx-card-next]') !== null`, 'the step control')
  const sizes = await app.page.eval<number[]>(`
    return [...document.querySelectorAll('[role="dialog"] [data-tx-card-step] button')].flatMap((button) => {
      const box = button.getBoundingClientRect()
      return [box.width, box.height]
    })`)
  expect(sizes.length).toBe(4)
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(40)
  const first = await app.page.eval<string>(`return ${CARD_ID}`)
  await app.click('[role="dialog"] [data-tx-card-next]')
  await app.waitFor(`return ${CARD_ID} !== ${JSON.stringify(first)}`, 'the next operation in the sheet')
  expect(await app.text('[data-tx-card-place]')).toMatch(/^2 из /)
})

// Day headers of the operations list name each currency of a day in its own units, on one line, without a sideways scroll.
for (const width of [360, 390, 1280] as const) {
  test(`operations list day headers keep one line with per-currency totals at ${width}px`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/money/operations', { width })
    await app.waitFor(
      `return document.querySelector('[data-tx-day-header] [data-money-sums]') !== null`,
      'a multi-currency day',
    )
    const fit = await app.page.eval<{ heights: number[]; wide: boolean; overflowing: number; multi: string[] }>(`
      const heads = [...document.querySelectorAll('[data-tx-day-header]')]
      return {
        heights: heads.map((head) => head.getBoundingClientRect().height),
        wide: document.documentElement.scrollWidth > window.innerWidth,
        overflowing: heads.filter((head) => head.scrollWidth > head.clientWidth).length,
        multi: heads.map((head) => head.textContent ?? '').filter((text) => text.includes('·')) }`)
    expect(new Set(fit.heights).size).toBe(1)
    expect(fit.overflowing).toBe(0)
    expect(fit.wide).toBe(false)
    expect(fit.multi.length).toBeGreaterThan(0)
  })
}

// T7: an exchange reads both sides on the right (desktop `−60 000 ₽ → +640 USDT`, phone received over given), the route in the line.
const TOKEN = `{ symbol: 'USDT', name: 'USDT', coingecko_id: null, chain: 'fiat', contract: null, quote: 'USDT' }`
const RUBLE = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
for (const width of [360, 390, 1280] as const) {
  test(`an exchange row shows both sides and keeps one line at ${width}px`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.page.eval(`const { call } = await import('/src/shared/api/ipc.ts')
      const bank = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T7 Тинькофф ${width}', opening: { asset: ${RUBLE}, amount: '100000' } } })
      const desk = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: 'T7 Bybit ${width}', opening: { asset: ${TOKEN}, amount: '0' } } })
      const common = { timestamp: new Date().toISOString(), comment: '', categories: [], flow_id: null, contact_id: null,
        price_usd: null, fx_override: null, price: null, price_currency: null }
      await call('add_transaction', { input: { type: 'convert', common,
        from: { account: { store: bank.id }, asset: ${RUBLE}, amount: '60000' },
        to: { account: { store: desk.id }, asset: ${TOKEN}, amount: '640' }, fee: null, rate_override: null } })
      const { queryClient } = await import('/src/app/providers/query/index.ts')
      await queryClient.invalidateQueries()
      return true`)
    await app.at('/money/operations', { width })
    const mine = `[...document.querySelectorAll('[data-tx-row]')].find((node) => node.textContent.includes('T7 Bybit ${width}'))`
    await app.waitFor(`return ${mine} !== undefined`, 'the exchange row')
    const sides = await app.page.eval<{ given: string; got: string; line: string }>(`
      const row = ${mine}
      return { given: row.querySelector('[data-tx-given]').textContent, got: row.querySelector('[data-tx-got]').textContent,
        line: row.querySelector('[data-tx-line]').textContent }`)
    expect(sides.given.replace(/\s+/g, ' ').trim()).toMatch(/^[−-]60\s?000\s?₽$/)
    expect(sides.got.replace(/\s+/g, ' ').trim()).toMatch(/^\+640\s?USDT$/)
    expect(sides.line).toContain(`T7 Тинькофф ${width} → T7 Bybit ${width}`)
    const fit = await app.page.eval<{ wrapped: boolean; stacked: boolean; titleCut: boolean; wide: boolean }>(`
      const row = ${mine}
      const high = (selector) => row.querySelector(selector).getBoundingClientRect().height
      const sides = row.querySelector('[data-tx-sides]').getBoundingClientRect()
      const given = row.querySelector('[data-tx-given]').getBoundingClientRect()
      const got = row.querySelector('[data-tx-got]').getBoundingClientRect()
      return { wrapped: high('[data-tx-given]') > 24 || high('[data-tx-got]') > 24, stacked: given.top >= got.bottom - 1,
        titleCut: sides.width > row.getBoundingClientRect().width / 2,
        wide: document.documentElement.scrollWidth > document.documentElement.clientWidth }`)
    expect(fit.wrapped).toBe(false)
    expect(fit.stacked).toBe(width < 768)
    expect(fit.titleCut).toBe(false)
    expect(fit.wide).toBe(false)
  })
}
