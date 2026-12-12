import { type App, expect, test, type Width } from '../harness/app'

// purchases-journal J1-J4: the card purchases of the crypto module stand in «Операции» → «Список» among the operations
// in the core's order, marked «Карта»; the filter «Покупки по карте» keeps only them; «Все операции» of a category lists
// the purchases its figure counts; the search finds one by its shop; a pick skips them. The mock's purchases are of
// November 2026.
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const NOVEMBER = 'from=2026-11-01&to=2026-11-30'
const ROW = '[data-tx-row="card:mock-1"]'

const rowsShown = (app: App) =>
  app.page.eval<string[]>(`return [...document.querySelectorAll('[data-tx-row]')].map((row) => row.dataset.txRow)`)

/** The rows of the core's merged page, in its order. */
const corePage = (app: App, filter: string) =>
  app.page.eval<{ ids: string[]; total: number }>(
    `${CALL} const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
     const page = await call('list_transactions_page', { filter: emptyTxFilter(${filter}), offset: 0, limit: null, purchases: true })
     const ids = page.items.map((tx) => Object.values(tx)[0].meta.id)
     for (const placed of page.purchases ?? []) ids.splice(placed.at, 0, placed.row.event_id)
     return { ids, total: page.total }`,
  )

async function journal(app: App, width: Width, query = NOVEMBER, theme: 'dark' | 'light' = 'light') {
  await app.unlock({ locale: 'ru' })
  await app.cryptoModule(true)
  await app.at(`/money/operations?${query}`, { width, theme })
  // A palette left open by the test before stays over the page on a phone.
  if (await app.exists('[data-command-palette] input')) await app.press('Escape')
  await app.waitFor(`return document.querySelector('${ROW}') !== null`, 'the purchase in the journal')
}

for (const width of [1280, 390] as const) {
  test(`${width}: the journal holds a purchase in the core's place, marked «Карта»`, async ({ app }) => {
    await journal(app, width)
    const core = await corePage(app, `{ from: '2026-11-01', to: '2026-11-30' }`)
    const shown = await rowsShown(app)
    expect(shown).toContain('card:mock-1')
    expect(shown).toEqual(core.ids.filter((id) => shown.includes(id)))
    expect(await app.text(`${ROW} [data-purchase-mark]`)).toBe('Карта')
    expect(await app.text(`${ROW} [data-purchase-line]`)).toContain('Bybit')
    // The mark never makes the row taller than an operation's, nor cuts the wallet off.
    const sizes = await app.page.eval<{ purchase: number; plain: number; walletCut: boolean }>(
      `const heights = [...document.querySelectorAll('[data-tx-row]:not([data-tx-purchase])')].map((row) => row.getBoundingClientRect().height).sort((left, right) => left - right)
       const plain = heights[Math.floor(heights.length / 2)]
       const line = document.querySelector('${ROW} [data-purchase-line]')
       return { purchase: document.querySelector('${ROW}').getBoundingClientRect().height, plain,
         walletCut: line.scrollWidth > line.clientWidth + 1 && !line.textContent.trim().endsWith('Bybit') }`,
    )
    expect(sizes.purchase).toBeLessThanOrEqual(sizes.plain + 1)
    await app.page.eval(`document.querySelector('${ROW}').scrollIntoView({ block: 'center' }); return true`)
    await app.screenshot(`pj-journal-${width}-light`)
    await app.click(`${ROW} [data-purchase-open]`)
    await app.waitFor(`return document.querySelector('[data-crypto-op-card="card:mock-1"]') !== null`, 'its card')
  })

  test(`${width}: «Покупки по карте» keeps only them, in the address and as a chip`, async ({ app }) => {
    await journal(app, width)
    await app.click('[data-filter-more]')
    await app.waitFor(`return document.querySelector('#tx-filter-more-card_purchases') !== null`, 'the switch')
    await app.page.eval(
      `document.querySelector('#tx-filter-more-card_purchases').scrollIntoView({ block: 'center' }); return true`,
    )
    await app.screenshot(`pj-filter-sheet-${width}-light`)
    await app.click('#tx-filter-more-card_purchases')
    await app.click('[data-filter-apply]')
    await app.waitFor(`return location.search.includes('card=1')`, 'the address')
    await app.waitFor(
      `const rows = [...document.querySelectorAll('[data-tx-row]')]
       return rows.length > 0 && rows.every((row) => row.hasAttribute('data-tx-purchase'))`,
      'only purchases',
    )
    expect(await app.page.eval<string>(`return document.body.textContent`)).toContain('Покупки по карте')
    const core = await corePage(app, `{ from: '2026-11-01', to: '2026-11-30', card_purchases: true }`)
    expect((await rowsShown(app)).sort()).toEqual([...core.ids].sort())
    await app.screenshot(`pj-filter-on-${width}-light`)
  })

  test(`${width}: «Все операции» of a category lists what its figure counts`, async ({ app }) => {
    await journal(app, width, `cat=food_delivery&${NOVEMBER}`)
    const counted = await app.page.eval<string[]>(
      `${CALL} return (await call('list_card_purchases', { input: { from: '2026-11-01', to: '2026-11-30', category: 'food_delivery' } })).map((row) => row.event_id)`,
    )
    expect(counted.length).toBeGreaterThan(0)
    const shown = await rowsShown(app)
    for (const id of counted) expect(shown).toContain(id)
    const core = await corePage(app, `{ from: '2026-11-01', to: '2026-11-30', category: 'food_delivery' }`)
    expect(shown.length).toBe(core.total)
  })

  test(`${width}: the search finds a purchase by its shop and opens its card`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.cryptoModule(true)
    await app.at('/money/operations', { width, theme: 'light' })
    await app.click('[data-command-palette-trigger]')
    await app.waitFor(`return document.querySelector('[data-command-palette] input') !== null`, 'the palette')
    await app.page.eval(`document.querySelector('[data-command-palette] input').focus(); return true`)
    await app.page.send('Input.insertText', { text: 'Invented Cafe' })
    await app.waitFor(
      `return document.querySelector('[data-palette-purchase="card:mock-1"]') !== null`,
      'the purchase found',
    )
    expect(await app.text('[data-palette-purchase="card:mock-1"]')).toContain('Карта')
    await app.screenshot(`pj-search-${width}-light`)
    await app.click('[data-palette-purchase="card:mock-1"]')
    await app.waitFor(`return document.querySelector('[data-crypto-op-card="card:mock-1"]') !== null`, 'its card')
    await app.press('Escape')
  })
}

test('1280: a pick with a purchase skips it and says so', async ({ app }) => {
  await journal(app, 1280)
  const day = await app.page.eval<string>(
    `const row = document.querySelector('${ROW}'); return row.closest('[data-tx-day]').querySelector('[data-tx-row]:not([data-tx-purchase])')?.dataset.txRow ?? ''`,
  )
  expect(day).not.toBe('')
  await app.page.eval(
    `document.querySelector('[data-tx-row="${day}"]').scrollIntoView({ block: 'center' }); return true`,
  )
  await app.click(`[data-tx-row="${day}"] [data-tx-select]`)
  await app.page.eval(
    `document.querySelector('${ROW}').closest('[data-tx-day]').querySelector('[data-tx-select-day]').click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-bulk-skipped]') !== null`, 'the note')
  expect(await app.text('[data-tx-bulk-skipped]')).toMatch(/Покупки по карте не меняются: \d/)
  expect(await app.exists('[data-tx-bulk-export]')).toBe(true)
  await app.screenshot('pj-pick-mixed-1280-light')
})

test('390: a pick of purchases only says why nothing can be done', async ({ app }) => {
  await journal(app, 390, `${NOVEMBER}&card=1`)
  await app.click('[data-filter-pick-all]')
  await app.waitFor(`return document.querySelector('[data-tx-bulk-skipped]') !== null`, 'the note')
  expect(await app.text('[data-tx-bulk-skipped]')).toContain('Покупки по карте здесь не меняются')
  expect(await app.exists('[data-tx-bulk-more]')).toBe(false)
  await app.screenshot('pj-pick-only-390-light')
})

for (const width of [1280, 390] as const) {
  test(`${width}: the dark theme`, async ({ app }) => {
    await journal(app, width, NOVEMBER, 'dark')
    await app.page.eval(`document.querySelector('${ROW}').scrollIntoView({ block: 'center' }); return true`)
    await app.screenshot(`pj-journal-${width}-dark`)
    await app.at(`/money/operations?${NOVEMBER}&card=1`, { width, theme: 'dark' })
    await app.waitFor(`return document.querySelector('${ROW}') !== null`, 'the filtered list')
    await app.screenshot(`pj-filter-on-${width}-dark`)
    await app.click('[data-filter-more]')
    await app.waitFor(`return document.querySelector('#tx-filter-more-card_purchases') !== null`, 'the switch')
    await app.page.eval(
      `document.querySelector('#tx-filter-more-card_purchases').scrollIntoView({ block: 'center' }); return true`,
    )
    await app.screenshot(`pj-filter-sheet-${width}-dark`)
    await app.press('Escape')
    await app.click('[data-command-palette-trigger]')
    await app.waitFor(`return document.querySelector('[data-command-palette] input') !== null`, 'the palette')
    await app.page.eval(`document.querySelector('[data-command-palette] input').focus(); return true`)
    await app.page.send('Input.insertText', { text: 'Invented Cafe' })
    await app.waitFor(`return document.querySelector('[data-palette-purchase="card:mock-1"]') !== null`, 'found')
    await app.screenshot(`pj-search-${width}-dark`)
    await app.press('Escape')
  })
}
