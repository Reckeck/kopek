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
    const { billPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const bill = billPeriodOf(new Date())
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
