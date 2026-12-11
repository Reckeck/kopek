import { type App, expect, test, type Width } from '../harness/app'

// card-fx T13b: the card purchases of a followed exchange stand in every list whose figure counts them, open the card of
// their operation where they are, and the exchange's card says what its last reading left out. The mock's purchases
// are of November 2026.
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const MONTH = '2026-11'
const CATEGORY = 'food_delivery'

const cardOpen = (app: App, id: string) =>
  app.waitFor(`return document.querySelector('[data-crypto-op-card="${id}"]') !== null`, `the card of ${id}`)
const cardClosed = (app: App) =>
  app.waitFor(`return document.querySelector('[data-crypto-op-card]') === null`, 'the card to close')
const back = (app: App) => app.page.eval(`history.back(); return true`)
const address = (app: App) => app.page.eval<string>(`return location.pathname + location.search`)
/** The operations the core summed in a row of the month's flow. */
const summed = (app: App, key: string) =>
  app.page.eval<string[]>(
    `${CALL} const flow = await call('get_month_flow', { month: '${MONTH}', basis: 'period' })
     return flow.groups.flatMap((group) => group.rows).find((row) => row.key === '${key}')?.tx_ids ?? []`,
  )
/** How far the rows of a feed differ in height: a purchase is as tall as a payment, give or take the hairline. */
const heightSpread = (app: App, scope: string) =>
  app.page.eval<number>(
    `const all = [...document.querySelectorAll('${scope} [data-feed-row]')].map((row) => row.getBoundingClientRect().height)
     return Math.max(...all) - Math.min(...all)`,
  )

for (const width of [1280, 390] as const) {
  test(`${width}: a category's list holds its purchases, one opens its card and Back returns`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at(`/money/category/${CATEGORY}?month=${MONTH}`, { width })
    const row = '[data-category-operations] [data-purchase-row="card:mock-1"]'
    await app.waitFor(
      `return document.querySelector('[data-category-operations] [data-feed-row]') !== null`,
      'the feed',
    )
    while (await app.exists('[data-category-operations] [data-feed-more]')) {
      const before = await app.page.eval<number>(`return document.querySelectorAll('[data-feed-row]').length`)
      await app.click('[data-category-operations] [data-feed-more]')
      await app.waitFor(`return document.querySelectorAll('[data-feed-row]').length > ${before}`, 'more rows')
    }
    expect(await app.text(`${row} [data-purchase-title]`)).toBe('Invented Cafe')
    expect(await app.text(`${row} [data-purchase-line]`)).toMatch(
      width === 390 ? /^Доставка еды · \s*Bybit/ : /Доставка еды · Invented City · .*Bybit/,
    )
    expect(await heightSpread(app, '[data-category-operations]')).toBeLessThanOrEqual(1)
    const ids = await summed(app, `category:${CATEGORY}`)
    expect(ids).toContain('card:mock-1')
    expect(await app.page.eval<number>(`return document.querySelectorAll('[data-feed-row]').length`)).toBe(ids.length)
    await app.page.eval(`document.querySelector('[data-category-operations]').scrollIntoView(); return true`)
    await app.screenshot(`cpl-category-${width}`)

    const from = await address(app)
    await app.click(`${row} [data-purchase-open]`)
    await cardOpen(app, 'card:mock-1')
    expect(await app.exists('[data-crypto-op-panel]')).toBe(width === 1280)
    expect(await address(app)).toContain('op=card')
    await app.screenshot(`cpl-category-card-${width}`)
    await back(app)
    await cardClosed(app)
    expect(await address(app)).toBe(from)
  })

  test(`${width}: the flow's row lists exactly what it sums, a refund with a plus`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at(`/money?month=${MONTH}`, { width })
    const row = '[data-flow-row="category:groceries"]'
    await app.waitFor(`return document.querySelector('[data-flow-group="flexible"]') !== null`, 'the flow')
    if (!(await app.exists(row))) await app.click('[data-flow-group="flexible"] [data-flow-toggle]')
    await app.waitFor(`return document.querySelector('${row}') !== null`, 'the category')
    await app.click(`${row} [data-flow-pick]`)
    const feed = '[data-flow-feed]'
    await app.waitFor(`return document.querySelector('${feed} [data-feed-row]') !== null`, 'the operations')
    const ids = await summed(app, 'category:groceries')
    expect(ids).toEqual(expect.arrayContaining(['card:mock-2', 'card-refund:mock-2']))
    await app.waitFor(
      `return document.querySelector('${feed} [data-feed-count]')?.textContent.trim() === '${ids.length}'`,
      'the count',
    )
    while (await app.exists(`${feed} [data-feed-more]`)) {
      const before = await app.page.eval<number>(`return document.querySelectorAll('${feed} [data-feed-row]').length`)
      await app.click(`${feed} [data-feed-more]`)
      await app.waitFor(`return document.querySelectorAll('${feed} [data-feed-row]').length > ${before}`, 'more rows')
    }
    const refund = `${feed} [data-purchase-row="card-refund:mock-2"]`
    expect(await app.text(`${refund} [data-purchase-price]`)).toMatch(/^\+?2\s?150/)
    if (width === 390) expect(await app.text(`${refund} [data-purchase-line]`)).toMatch(/^Возврат · /)
    else expect(await app.text(`${refund} [data-purchase-state]`)).toBe('возврат')
    await app.page.eval(`document.querySelector('${refund}').scrollIntoView({ block: 'center' }); return true`)
    await app.screenshot(`cpl-flow-${width}`)
    await app.click(`${refund} [data-purchase-open]`)
    await cardOpen(app, 'card-refund:mock-2')
    await back(app)
    await cardClosed(app)
    expect(await address(app)).toContain('/money')
  })

  test(`${width}: a day of the calendar lists the purchases its count holds`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at(`/money/operations?view=calendar&month=${MONTH}`, { width })
    await app.waitFor(`return document.querySelector('[data-calendar-cell]') !== null`, 'the calendar')
    const day = await app.page.eval<{ date: string; count: number }>(
      `${CALL} const rows = await call('list_card_purchases', { input: { from: '${MONTH}-01', to: '${MONTH}-30' } })
       const date = rows.find((row) => row.event_id === 'card:mock-1').day
       const month = await call('get_calendar', { month: '${MONTH}' })
       return { date, count: month.days.find((entry) => entry.date === date).tx_count }`,
    )
    await app.click(`[data-calendar-cell][data-date="${day.date}"]`)
    const row = '[data-purchase-row="card:mock-1"]'
    await app.waitFor(`return document.querySelector('${row}') !== null`, 'the purchase in the day')
    expect(Number(await app.text('[data-feed-count]'))).toBe(day.count)
    // A long line is cut short, the sums stay inside the panel.
    expect(
      await app.page.eval<boolean>(
        `const price = document.querySelector('${row} [data-purchase-price]').getBoundingClientRect()
         return price.right <= document.querySelector('[data-calendar-day-panel]').getBoundingClientRect().right`,
      ),
    ).toBe(true)
    await app.screenshot(`cpl-day-${width}`)
    await app.click(`${row} [data-purchase-open]`)
    await cardOpen(app, 'card:mock-1')
    await app.screenshot(`cpl-day-card-${width}`)
    await back(app)
    await cardClosed(app)
    await app.waitFor(`return document.querySelector('${row}') !== null`, 'the day again')
  })

  test(`${width}: the exchange's card says what was not read and how long the first reading takes`, async ({ app }) => {
    await exchangeCard(app, width)
    // «Read: 5 purchases» beside «the purchases were not read» would contradict itself.
    expect(await app.exists('[data-exchange-read]')).toBe(false)
    expect(await app.text('[data-exchange-not-read="card_access"]')).toMatch(
      /ключу не хватает доступа .* включите чтение карты/,
    )
    expect(await app.text('[data-exchange-left-out]')).toContain('SOL')
    await app.screenshot(`cpl-exchange-${width}`)

    await app.page.eval(
      `const { mockImportRuns } = await import('/src/shared/api/mock/exchange-data.ts')
       mockImportRuns[0] = { ...mockImportRuns[0], not_read: [], reconcile_left_out: [] }
       const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries(); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-exchange-read]') !== null`, 'what was read')
    expect(await app.text('[data-exchange-read]')).toBe('Прочитано по карте: покупки — 5, возвраты — 1.')

    // A second press while the first reading runs is news, not an error.
    await app.page.eval(
      `${CALL} const id = location.pathname.split('/').at(-1); call('import_bybit_history', { input: { store_id: id } })
       document.querySelector('[data-exchange-sync]').click(); return true`,
    )
    await app.waitFor(`return /Чтение уже идёт/.test(document.body.textContent)`, 'the notice')

    await app.page.eval(
      `const { mockImportRuns } = await import('/src/shared/api/mock/exchange-data.ts'); mockImportRuns.length = 0
       const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries(); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-exchange-first-read]') !== null`, 'the first-read line')
    expect(await app.text('[data-exchange-first-read]')).toContain('несколько минут')
    await app.screenshot(`cpl-exchange-first-${width}`)
  })
}

/** The demo's Bybit wallet connected, its last reading without access to the card and with a coin left out. */
async function exchangeCard(app: App, width: Width) {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  const id = await app.page.eval<string>(
    `${CALL} const { mockImportRuns, mockKeyStatus } = await import('/src/shared/api/mock/exchange-data.ts')
     const wallet = (await call('list_stores')).find((store) => store.kind === 'exchange' && !store.parent_id)
     mockKeyStatus.value = { ...mockKeyStatus.value, configured: true, hint: 'read…0002' }
     mockImportRuns.length = 0
     mockImportRuns.push({ id: 'cpl-run', store_id: wallet.id, at: new Date().toISOString(), source: 'manual', fetched: 9, staged: 0,
       known: 0, filtered: 0, confirmed: 9, trades: 0, transfers: 0, reconcile_tx_id: null, error: null,
       history: { purchases: 5, refunds: 1, conversions: 1, airdrops: 0, moves: 2, updated: 0, removed: 0, not_matched: 0, left_out: 0, openings: 0, differences: 0 },
       not_read: ['card_access'], reconcile_left_out: ['SOL'] })
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     return wallet.id`,
  )
  await app.at(`/stores/${id}`, { width })
  await app.waitFor(`return document.querySelector('[data-exchange-not-read]') !== null`, 'the notes')
  await app.page.eval(`document.querySelector('[data-exchange-card]').scrollIntoView({ block: 'center' }); return true`)
}
