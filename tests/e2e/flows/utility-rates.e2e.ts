import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

// Owner Q93: a tariff change applies from its month; bills before it and booked operations keep the old tariff.
test('a tariff changed from the next bill keeps the booked months at the old tariff', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, itemId, bill } = await app.page.eval<{
    propertyId: string
    itemId: string
    bill: string
  }>(`${CALL}
    const { previousPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const bill = previousPeriodOf(new Date())
    const property = (await call('list_stores')).find((entry) => entry.kind === 'property' && !entry.parent_id)
    const item = await call('create_utility_item', { input: {
      name: 'Q93 свет', active: true, kind: { metered: { unit: 'кВт·ч', tariff: '6', formula: null, zones: [] } },
      currency: 'usd', property_id: property.id, store_id: null, category: 'utilities',
    } })
    for (let back = 4; back >= 0; back--) {
      await call('add_meter_reading', { input: { item_id: item.id, value: String(2000 - back * 100), period: shiftPeriod(bill, -back) } })
    }
    for (let back = 3; back >= 1; back--) {
      await call('pay_utility_bill', { input: { property_id: property.id, period: shiftPeriod(bill, -back), store_id: '',
        lines: [{ item_id: item.id, amount: '600', reading: null, zone_readings: [] }] } })
    }
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id, bill }`)

  await app.at(`/stores/${propertyId}?item=${itemId}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] #utility-tariff') !== null`,
    'the item sheet',
  )
  expect(await app.page.eval<boolean>(`return document.querySelector('[data-rates-from]') !== null`)).toBe(false)
  await app.type('#utility-tariff', '7')
  await app.waitFor(`return document.querySelector('[data-rates-from]') !== null`, 'the «from which month» question')
  await app.screenshot('q93-rates-from')
  await app.click('[data-overlay="utility"] [data-wizard-save]')
  await app.waitFor(`return !location.search.includes('item=')`, 'the sheet to close')

  const after = await app.page.eval<{ paid: string[]; months: Record<string, string>; rates: UtilityRate[] }>(`${CALL}
    const item = (await call('list_utility_items')).find((entry) => entry.id === '${itemId}')
    const trend = await call('get_meter_trend', { itemId: '${itemId}' })
    const paid = trend.months.flatMap((month) => month.payments.map((tx) => tx.payment.amount))
    return { paid, months: Object.fromEntries(trend.months.map((month) => [month.period, month.amount])), rates: item.rates ?? [] }`)
  expect(after.paid.map(Number)).toEqual([600, 600, 600])
  expect(after.rates.at(-1)).toMatchObject({ from: bill, tariff: '7' })
  const amounts = Object.entries(after.months).sort(([left], [right]) => left.localeCompare(right))
  expect(amounts.slice(1).map(([, value]) => Number(value))).toEqual([600, 600, 600, 700])
})
