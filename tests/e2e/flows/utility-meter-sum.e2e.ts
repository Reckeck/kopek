import { expect, test } from '../harness/app'
import type { App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const SHEET = '[data-overlay="utility-month"]'
const PLAIN = `.replace(/[\\s\\u00a0\\u202f]/g, '')`

interface Setup {
  propertyId: string
  itemId: string
  month: string
}

/** A home with one metered item (tariff per unit) that has a base reading two months back; the sheet opens on the month between. */
async function setupMeter(app: App, name: string, tariff: string, base: string): Promise<Setup> {
  await app.unlock({ locale: 'ru' })
  return app.page.eval<Setup>(`${CALL}
    const { previousPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const bill = previousPeriodOf(new Date())
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    for (const other of (await call('list_utility_items')).filter((entry) => entry.property_id === property.id)) {
      const { id, rates, ...item } = other
      await call('update_utility_item', { input: { id, item: { ...item, active: false }, rates_from: null } })
    }
    const item = await call('create_utility_item', { input: {
      name: '${name}', active: true, kind: { metered: { unit: 'м³', tariff: '${tariff}', formula: null, zones: [] } },
      currency: 'usd', property_id: property.id, store_id: wallet.id, category: 'utilities',
    } })
    await call('add_meter_reading', { input: { item_id: item.id, value: '${base}', period: shiftPeriod(bill, -2) } })
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id, month: shiftPeriod(bill, -1) }`)
}

async function openMonth(app: App, setup: Setup, width: 390 | 1280) {
  await app.at(`/stores/${setup.propertyId}?bill=1`, { width })
  await app.waitFor(`return document.querySelector('${SHEET} [data-month-chips]') !== null`, 'the month sheet')
  await app.click(`${SHEET} [data-month-chip="${setup.month}"]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-chip="${setup.month}"]')?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('${SHEET} [data-month-row="${setup.itemId}"]') !== null`,
    'the month with the meter',
  )
}

const rowText = (setup: Setup, part: string) =>
  `return (document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] ${part}')?.textContent ?? '')${PLAIN}`

async function sheetOverflow(app: App) {
  return app.page.eval<string[]>(`
    const sheet = document.querySelector('${SHEET}')
    const box = sheet.getBoundingClientRect()
    const outside = [...sheet.querySelectorAll('button, input, label, span, b, p')]
      .filter((node) => node.getBoundingClientRect().width > 0 && !node.closest('[data-month-chips]'))
      .filter((node) => {
        const rect = node.getBoundingClientRect()
        return rect.left < box.left - 1 || rect.right > box.right + 1
      })
      .map((node) => 'outside: ' + node.outerHTML.slice(0, 80))
    const scrolled = [sheet, ...sheet.querySelectorAll('*')]
      .filter((node) => !node.closest('[data-month-chips]') && !node.classList.contains('sr-only'))
      .filter((node) => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== 'visible')
      .map((node) => 'scrolls sideways: ' + node.outerHTML.slice(0, 80))
    return outside.concat(scrolled)
      .concat(document.documentElement.scrollWidth > document.documentElement.clientWidth ? ['the page scrolls sideways'] : [])`)
}

// Owner 2026-12-17: write the sum, the reading is counted from it and the month shows how it came.
for (const width of [390, 1280] as const) {
  test(`a typed sum gives the reading, the paid month marks it «по сумме» at ${width}`, async ({ app }) => {
    const setup = await setupMeter(app, 'Q5 вода', '15', '1100')
    await openMonth(app, setup, width)
    const amount = `${SHEET} [data-month-row="${setup.itemId}"] input[aria-label$="Q5 вода»"]`
    await app.type(amount, '200')
    await app.waitFor(`${rowText(setup, '[data-month-sum-hint]')}.includes('13,33')`, 'the hint with the used amount')
    expect(await app.page.eval<string>(rowText(setup, '[data-month-sum-hint]'))).toContain('1113,33')
    expect(
      await app.page.eval<boolean>(
        `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-month-calc]') === null`,
      ),
    ).toBe(true)
    await app.screenshot(`meter-sum-hint-${width}`)

    await app.click(`${SHEET} [data-month-pay]`)
    await app.waitFor(
      `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-month-paid]') !== null`,
      'the month turns paid',
    )
    await app.click(`${SHEET} [data-month-row="${setup.itemId}"] [data-month-meter-toggle]`)
    await app.waitFor(
      `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-meter-source="from_sum"]') !== null`,
      'the «по сумме» badge',
    )
    expect(await app.page.eval<string>(rowText(setup, '[data-meter-reading]'))).toBe('1113,33')
    // A paid month has nothing left to tick: no «Отметьте хотя бы одну строку» after a payment that went through.
    expect(await app.page.eval<boolean>(`return document.querySelector('${SHEET} [role="alert"]') === null`)).toBe(true)
    if (width === 390) expect(await sheetOverflow(app)).toEqual([])
    await app.screenshot(`meter-sum-${width}`)
  })
}

// Owner 2026-12-17: the paid sum does not match the formula: say so, and let the month's formula be fixed.
for (const width of [390, 1280] as const) {
  test(`a sum off the formula warns, and the month's formula is fixed after paying at ${width}`, async ({ app }) => {
    const setup = await setupMeter(app, 'Q6 газ', '6', '1000')
    await openMonth(app, setup, width)
    await app.type(`${SHEET} input[aria-label^="Q6 газ,"]`, '1100')
    await app.type(`${SHEET} [data-month-row="${setup.itemId}"] input[aria-label$="Q6 газ»"]`, '650')
    await app.waitFor(
      `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-month-mismatch]') !== null`,
      'the live warning',
    )
    expect(await app.page.eval<string>(rowText(setup, '[data-month-mismatch]'))).toContain('Несходится')
    await app.screenshot(`meter-mismatch-${width}`)

    await app.click(`${SHEET} [data-month-pay]`)
    await app.waitFor(
      `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-month-paid]') !== null
        && document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-month-mismatch]') !== null`,
      'the paid month with the warning',
    )
    await app.click(`${SHEET} [data-month-row="${setup.itemId}"] [data-month-fix-formula]`)
    await app.waitFor(
      `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-meter-formula-input]') !== null`,
      'the formula field',
    )
    await app.type(`${SHEET} [data-month-row="${setup.itemId}"] [data-meter-formula-input]`, 'расход * 6.5')
    await app.click(`${SHEET} [data-month-row="${setup.itemId}"] [data-meter-formula-save]`)
    await app.waitFor(
      `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-month-mismatch]') === null
        && (document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-meter-formula]')?.textContent ?? '').includes('6,5')`,
      'the formula in force and no warning',
    )
    // The reading was typed: a new formula of the month leaves it typed (the core does not count it from the sum).
    expect(
      await app.page.eval<boolean>(
        `return document.querySelector('${SHEET} [data-month-row="${setup.itemId}"] [data-meter-source="typed"]') !== null`,
      ),
    ).toBe(true)
    if (width === 390) expect(await sheetOverflow(app)).toEqual([])
    await app.screenshot(`meter-formula-${width}`)
  })
}

const CARD = '[data-tx-card-meter]'

/** Pays the setup's item for its month through the command (`reading` null = only the sum) and gives the payment's id. */
async function payMonth(app: App, setup: Setup, amount: string, reading: string | null): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const stores = await call('list_stores')
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    await call('pay_utility_bill', { input: {
      property_id: '${setup.propertyId}', period: '${setup.month}', store_id: wallet.id, timestamp: new Date().toISOString(),
      lines: [{ item_id: '${setup.itemId}', amount: '${amount}', reading: ${reading === null ? 'null' : `'${reading}'`}, reading_day: null, zone_readings: [], move_split: null }],
    } })
    ${REFRESH}
    const meter = await call('utility_month_meter', { itemId: '${setup.itemId}', period: '${setup.month}' })
    return meter.tx_ids[0]`)
}

async function openCard(app: App, txId: string, width: 390 | 1280) {
  await app.at(`/money/operations?open=tx:${txId}`, { width })
  await app.waitFor(
    `return document.querySelector('${CARD} [data-meter-line]') !== null`,
    'the meter block of the card',
  )
}

async function cardOverflow(app: App) {
  return app.page.eval<string[]>(`
    const card = document.querySelector('${CARD}')
    const box = card.getBoundingClientRect()
    return [...card.querySelectorAll('button, input, label, span, b, p')]
      .filter((node) => node.getBoundingClientRect().width > 0)
      .filter((node) => node.getBoundingClientRect().left < box.left - 1 || node.getBoundingClientRect().right > box.right + 1)
      .map((node) => 'outside: ' + node.outerHTML.slice(0, 80))
      .concat(document.documentElement.scrollWidth > document.documentElement.clientWidth ? ['the page scrolls sideways'] : [])`)
}

// Owner 2026-12-17 (M4): the card of a meter payment shows the same meter data as the month sheet.
for (const width of [390, 1280] as const) {
  test(`the card of a sum-only payment shows the reading «по сумме», and its formula changes the reading at ${width}`, async ({
    app,
  }) => {
    const setup = await setupMeter(app, 'Q7 вода', '15', '1100')
    const txId = await payMonth(app, setup, '200', null)
    await openCard(app, txId, width)
    expect(await app.text(`${CARD} [data-meter-source]`)).toBe('по сумме')
    expect(
      await app.page.eval<string>(
        `return (document.querySelector('${CARD} [data-meter-reading]')?.textContent ?? '')${PLAIN}`,
      ),
    ).toBe('1113,33')
    if (width === 390) expect(await cardOverflow(app)).toEqual([])
    await app.screenshot(`meter-card-${width}`)

    await app.type(`${CARD} [data-meter-formula-input]`, 'расход * 20')
    await app.click(`${CARD} [data-meter-formula-save]`)
    await app.waitFor(
      `return (document.querySelector('${CARD} [data-meter-reading]')?.textContent ?? '')${PLAIN} === '1110'`,
      'the reading counted by the operation formula',
    )
  })
}

// An operation written before any reading was typed shows the block too (computed on read).
test('an old payment without any typed reading of its month still shows the meter block', async ({ app }) => {
  const setup = await setupMeter(app, 'Q8 газ', '6', '1000')
  const txId = await payMonth(app, setup, '60', null)
  await openCard(app, txId, 1280)
  expect(await app.exists(`${CARD} [data-meter-source="from_sum"]`)).toBe(true)
  expect(await app.text(`${CARD} [data-meter-formula]`)).toContain('тариф')
})

const BACKFILL = '[data-overlay="utility-backfill"]'

/** An old payment: paid for its month with nothing but the sum, and the reading the payment derived is gone. */
async function payWithoutReading(app: App, setup: Setup, amount: string): Promise<string> {
  const txId = await payMonth(app, setup, amount, null)
  await app.page.eval(`
    const { readings } = await import('/src/shared/api/mock/planning/state.ts')
    for (let index = readings.length - 1; index >= 0; index--)
      if (readings[index].item_id === '${setup.itemId}' && readings[index].period === '${setup.month}') readings.splice(index, 1)
    ${REFRESH}`)
  return txId
}

async function backfillOverflow(app: App) {
  return app.page.eval<string[]>(`
    const sheet = document.querySelector('${BACKFILL}')
    const box = sheet.getBoundingClientRect()
    return [...sheet.querySelectorAll('button, input, label, span, b, p, li')]
      .filter((node) => node.getBoundingClientRect().width > 0)
      .filter((node) => node.getBoundingClientRect().left < box.left - 1 || node.getBoundingClientRect().right > box.right + 1)
      .map((node) => 'outside: ' + node.outerHTML.slice(0, 80))
      .concat(document.documentElement.scrollWidth > document.documentElement.clientWidth ? ['the page scrolls sideways'] : [])`)
}

// Owner 2026-12-17 (M5): an old payment has no reading; the item's sheet counts it from the sum, only after «Записать».
for (const width of [390, 1280] as const) {
  test(`the backfill counts the reading of an old payment from its sum at ${width}`, async ({ app }) => {
    const setup = await setupMeter(app, 'Q9 вода', '15', '1100')
    const txId = await payWithoutReading(app, setup, '200')
    await openCard(app, txId, width)
    expect(await app.exists(CARD)).toBe(true)

    await app.at(`/stores/${setup.propertyId}?item=${setup.itemId}`, { width })
    await app.waitFor(`return document.querySelector('[data-utility-backfill-open]') !== null`, 'the backfill button')
    await app.click('[data-utility-backfill-open]')
    await app.waitFor(
      `return document.querySelector('${BACKFILL} [data-backfill-month="${setup.month}"] [data-backfill-reading]') !== null`,
      'the month in the preview',
    )
    expect(
      await app.page.eval<string>(
        `return (document.querySelector('${BACKFILL} [data-backfill-month="${setup.month}"] [data-backfill-reading]')?.textContent ?? '')${PLAIN}`,
      ),
    ).toContain('1113,33')
    if (width === 390) expect(await backfillOverflow(app)).toEqual([])
    await app.screenshot(`meter-backfill-${width}`)

    await app.click(`${BACKFILL} [data-backfill-save]`)
    await app.waitFor(`return document.querySelector('${BACKFILL}') === null`, 'the dialog closes')
    await openCard(app, txId, width)
    await app.waitFor(
      `return document.querySelector('${CARD} [data-meter-source="from_sum"]') !== null`,
      'the card with the written reading',
    )
    expect(
      await app.page.eval<string>(
        `return (document.querySelector('${CARD} [data-meter-reading]')?.textContent ?? '')${PLAIN}`,
      ),
    ).toBe('1113,33')

    await app.at(`/stores/${setup.propertyId}?item=${setup.itemId}`, { width })
    await app.waitFor(`return document.querySelector('[data-utility-backfill-open]') !== null`, 'the backfill button')
    await app.click('[data-utility-backfill-open]')
    await app.waitFor(`return document.querySelector('${BACKFILL} [data-backfill-empty]') !== null`, 'the empty state')
  })
}
