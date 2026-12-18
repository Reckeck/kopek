import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const BLOCK = '[data-utility-month-block]'
const SHEET = '[data-overlay="utility-month"]'

// Owner 2026-12-05: «не понятно была ли операция» — the home's page says per item and month what became of it.
test("the home's page shows a month's status per item and pays it on that month", async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, itemId, month } = await app.page.eval<{
    propertyId: string
    itemId: string
    month: string
  }>(`${CALL}
    const { previousPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
    for (const other of (await call('list_utility_items')).filter((entry) => entry.property_id === property.id)) {
      const { id, rates, ...item } = other
      await call('update_utility_item', { input: { id, item: { ...item, active: false }, rates_from: null } })
    }
    const item = await call('create_utility_item', { input: {
      name: 'Q4 интернет', active: true, kind: { static: { amount: '700' } },
      currency: 'usd', property_id: property.id, store_id: wallet.id, category: 'utilities',
    } })
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id, month: shiftPeriod(previousPeriodOf(new Date()), -1) }`)

  await app.at(`/stores/${propertyId}`, { width: 390 })
  await app.waitFor(`return document.querySelector('${BLOCK} [data-utility-row]') !== null`, 'the status rows')
  await app.click(`${BLOCK} [data-month-chip="${month}"]`)
  await app.waitFor(
    `return document.querySelector('${BLOCK} [data-month-chip="${month}"]')?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('${BLOCK} [data-utility-row][data-state="due"]') !== null`,
    'the previous month as to pay',
  )
  expect(
    await app.page.eval<string>(
      `return document.querySelector('${BLOCK} [data-month-chip="${month}"]').dataset.status`,
    ),
  ).toBe('none')

  // Owner 18.12: one «Оплатить за месяц» under the rows, none on a row.
  expect(await app.exists(`${BLOCK} [data-utility-row] [data-utility-pay]`)).toBe(false)
  await app.click(`${BLOCK} [data-utility-pay]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-chip="${month}"]')?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('${SHEET} [data-month-row="${itemId}"]') !== null`,
    'the sheet opens on the same month',
  )
  await app.click(`${SHEET} [data-month-pay]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-row="${itemId}"] [data-month-paid]') !== null`,
    'paid',
  )
  await app.page.eval(`history.back(); return true`)
  await app.waitFor(`return document.querySelector('${SHEET}') === null`, 'the sheet closed')

  await app.waitFor(
    `return document.querySelector('${BLOCK} [data-month-chip="${month}"]')?.dataset.status === 'paid'
      && document.querySelector('${BLOCK} [data-utility-row][data-state="paid"] [data-month-paid]') !== null`,
    'the page shows the month as paid',
  )
  expect(await app.exists(`${BLOCK} [data-utility-pay]`)).toBe(false)
  expect(
    await app.page.eval<string>(
      `return document.querySelector('${BLOCK} [data-month-chip="${month}"]').getAttribute('aria-pressed')`,
    ),
  ).toBe('true')
})
