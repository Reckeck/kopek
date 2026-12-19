import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const SHEET = '[data-overlay="utility-month"]'

// Owner 2026-12-04: one month sheet — readings, the amount really paid and the payment of any recent month.
test('the month sheet takes a reading and a hand-typed amount for the previous month and pays it there', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, itemId, month } = await app.page.eval<{
    propertyId: string
    itemId: string
    month: string
  }>(`${CALL}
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
      name: 'Q3 свет', active: true, kind: { metered: { unit: 'кВт·ч', tariff: '6', formula: null, zones: [] } },
      currency: 'usd', property_id: property.id, store_id: wallet.id, category: 'utilities',
    } })
    await call('add_meter_reading', { input: { item_id: item.id, value: '1000', period: shiftPeriod(bill, -2) } })
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id, month: shiftPeriod(bill, -1) }`)

  await app.at(`/stores/${propertyId}?bill=1`, { width: 1280 })
  await app.waitFor(`return document.querySelector('${SHEET} [data-month-chips]') !== null`, 'the month sheet')
  await app.click(`${SHEET} [data-month-chip="${month}"]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-chip="${month}"]')?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('${SHEET} [data-month-row="${itemId}"]') !== null`,
    'the previous month with the meter',
  )
  expect(
    await app.page.eval<string>(
      `return document.querySelector('${SHEET} [data-month-chip="${month}"]').dataset.status`,
    ),
  ).toBe('none')

  await app.type(`${SHEET} input[aria-label^="Q3 свет,"]`, '1100')
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-row="${itemId}"] [data-month-calc]')?.textContent.includes('100')`,
    'the live calculation',
  )
  expect(await app.value(`${SHEET} [data-month-row="${itemId}"] input[aria-label$="Q3 свет»"]`)).toContain('600')
  await app.type(`${SHEET} [data-month-row="${itemId}"] input[aria-label$="Q3 свет»"]`, '550')

  await app.click(`${SHEET} [data-month-pay]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-chip="${month}"]')?.dataset.status === 'paid'
      && document.querySelector('${SHEET} [data-month-row="${itemId}"] [data-month-paid]') !== null`,
    'the month turns paid',
  )
  const booked = await app.page.eval<{ at: string; period: string; amount: string; reading: string | null }>(`${CALL}
    const trend = await call('get_meter_trend', { itemId: '${itemId}' })
    const entry = trend.months.find((row) => row.period === '${month}')
    const meta = entry.payments[0].payment.meta
    return { at: meta.timestamp, period: meta.period?.start ?? '', amount: entry.payments[0].payment.amount, reading: entry.reading }`)
  expect(booked.period.slice(0, 7)).toBe(month)
  expect(booked.at.slice(0, 7)).not.toBe(month)
  expect(Number(booked.amount)).toBe(550)
  expect(booked.reading).toBe('1100')
})

// Owner 2026-12-17 (screenshot): on a phone the sheet was wider than the screen and slid sideways.
test('the month sheet fits a phone screen', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const propertyId = await app.page.eval<string>(`${CALL}
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    await call('create_utility_item', { input: {
      name: 'Вода', active: true, kind: { static: { amount: '200' } },
      currency: 'thb', property_id: property.id, store_id: wallet.id, category: 'utilities',
    } })
    ${REFRESH}
    return property.id`)

  await app.at(`/stores/${propertyId}?bill=1`, { width: 390 })
  await app.waitFor(`return document.querySelector('${SHEET} [data-month-pay]') !== null`, 'the month sheet')
  const overflow = await app.page.eval<string[]>(`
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
  expect(overflow).toEqual([])
  await app.screenshot('utility-month-390')
})

// Owner 2026-12-17: the sheet ends at the current month, so a payment made in it can be entered.
test('the month sheet has a chip for the current month and pays it, rent included', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, month, rentId } = await app.page.eval<{
    propertyId: string
    month: string
    rentId: string
  }>(`${CALL}
    const { currentPeriodOf } = await import('/src/shared/lib/utility-period.ts')
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    for (const other of (await call('list_utility_items')).filter((entry) => entry.property_id === property.id)) {
      const { id, rates, ...item } = other
      await call('update_utility_item', { input: { id, item: { ...item, active: false }, rates_from: null } })
    }
    const rent = await call('create_utility_item', { input: {
      name: 'Q4 аренда', active: true, currency: 'usd', property_id: property.id, store_id: wallet.id, category: 'rent_mortgage',
      kind: { housing: { amount: '900', deposit: null, due_day: 31, automation_id: null, contract_from: null, contract_to: null,
        remind_days: 30, contact_id: null, deposit_settled: false } },
    } })
    ${REFRESH}
    return { propertyId: property.id, month: currentPeriodOf(new Date()), rentId: rent.id }`)

  await app.at(`/stores/${propertyId}?bill=${month}`, { width: 390 })
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-chip="${month}"]') !== null`,
    'the current month chip',
  )
  await app.waitFor(`return document.querySelector('${SHEET} [data-month-row="${rentId}"]') !== null`, 'the rent line')
  await app.screenshot('bill-month-rent-390')
  await app.click(`${SHEET} [data-month-pay]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-chip="${month}"]')?.dataset.status === 'paid'
      && document.querySelector('${SHEET} [data-month-row="${rentId}"] [data-month-paid]') !== null`,
    'the current month turns paid',
  )
  const booked = await app.page.eval<{ item: string | null; period: string }>(`${CALL}
    const bill = await call('get_utility_bill', { propertyId: '${propertyId}', period: '${month}' })
    const trend = await call('get_meter_trend', { itemId: '${rentId}' })
    const meta = trend.months.find((row) => row.period === '${month}').payments[0].payment.meta
    return { item: meta.utility_item_id ?? null, period: meta.period?.start ?? '' }`)
  expect(booked.item).toBe(rentId)
  expect(booked.period.startsWith(month)).toBe(true)
})
