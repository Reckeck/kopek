import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const SHEET = '[data-overlay="utility-backdate"]'

const paidMonths = (itemId: string) => `${CALL}
  const trend = await call('get_meter_trend', { itemId: '${itemId}' })
  return trend.months.flatMap((month) => month.payments.map((tx) => [tx.payment.meta.timestamp.slice(0, 7), Number(tx.payment.amount)]))`

// Owner Q93b: utilities entered back-dated when data moves from elsewhere.
test('past months of a meter are booked in their months at their tariff, skipped on a re-open and undone', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, itemId, months } = await app.page.eval<{
    propertyId: string
    itemId: string
    months: string[]
  }>(`${CALL}
    const { currentPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const bill = currentPeriodOf(new Date())
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    const item = await call('create_utility_item', { input: {
      name: 'Q93b свет', active: true, kind: { metered: { unit: 'кВт·ч', tariff: '6', formula: null, zones: [] } },
      currency: 'usd', property_id: property.id, store_id: wallet.id, category: 'utilities',
    } })
    await call('add_meter_reading', { input: { item_id: item.id, value: '1000', period: shiftPeriod(bill, -4) } })
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id, months: [-3, -2, -1].map((back) => shiftPeriod(bill, back)) }`)

  const fill = async (shot?: string) => {
    await app.at(`/stores/${propertyId}?backdate=${itemId}`, { width: 1280 })
    await app.waitFor(
      `return document.querySelectorAll('${SHEET} [data-backdate-month]').length === 4`,
      'three past months and the bill on screen',
    )
    for (const [index, value] of ['1100', '1250', '1300'].entries())
      await app.type(`${SHEET} [data-backdate-field="${months[index]}:"]`, value)
    if (shot) await app.screenshot(shot)
    await app.click(`${SHEET} [data-backdate-save]`)
    await app.waitFor(`return !location.search.includes('backdate=')`, 'the sheet to close')
    if (shot)
      await app.waitFor(
        `return [...document.querySelectorAll('[data-sonner-toast]')].some((el) => /3 месяца/.test(el.textContent))`,
        'the toast',
      )
  }
  const booked = [
    [months[0], 600],
    [months[1], 900],
    [months[2], 300],
  ]

  await fill('q93b-backdate')
  expect(await app.page.eval<[string, number][]>(paidMonths(itemId))).toEqual(booked)
  await app.clickText('[data-sonner-toast] button', 'Отменить')
  await app.waitFor(
    `${CALL} const trend = await call('get_meter_trend', { itemId: '${itemId}' })
     return trend.months.every((month) => !month.payments.length) && trend.months.length === 1`,
    'the operations and readings taken back',
  )

  await fill()
  expect(await app.page.eval<[string, number][]>(paidMonths(itemId))).toEqual(booked)
  await app.at(`/stores/${propertyId}?backdate=${itemId}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelectorAll('${SHEET} [data-backdate-paid]').length === 3`,
    'the paid months shown filled',
  )
  expect(
    await app.page.eval<string>(
      `return document.querySelector('${SHEET} [data-backdate-field="${months[1]}:"]').value`,
    ),
  ).toBe('1250')
  await app.click(`${SHEET} [data-backdate-save]`)
  await app.waitFor(
    `return [...document.querySelectorAll('[data-sonner-toast]')].some((el) => /Нечего записывать/.test(el.textContent))`,
    'nothing new',
  )
  expect(await app.page.eval<[string, number][]>(paidMonths(itemId))).toEqual(booked)
})

// Owner 04.12: a bill paid today for last month pays that month, not the month of the payment date.
test('paying last month on screen today marks last month paid in the past-months sheet', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, itemId, month } = await app.page.eval<{
    propertyId: string
    itemId: string
    month: string
  }>(`${CALL}
    const { previousPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const month = shiftPeriod(previousPeriodOf(new Date()), -1)
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    const item = await call('create_utility_item', { input: {
      name: 'Оплата за прошлый месяц', active: true, kind: { static: { amount: '700' } },
      currency: 'usd', property_id: property.id, store_id: wallet.id, category: 'utilities',
    } })
    await call('pay_utility_bill', { input: {
      property_id: property.id, period: month, store_id: wallet.id, timestamp: new Date().toISOString(),
      lines: [{ item_id: item.id, amount: '700', reading: null, reading_day: null, zone_readings: [] }],
    } })
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id, month }`)

  await app.at(`/stores/${propertyId}?backdate=${itemId}`, { width: 1280 })
  await app.waitFor(
    `return !!document.querySelector('${SHEET} [data-backdate-month="${month}"] [data-backdate-paid]')`,
    'the paid month shown filled',
  )
})
