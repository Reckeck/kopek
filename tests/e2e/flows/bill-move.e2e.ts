import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const SHEET = '[data-overlay="utility-month"]'

// Owner 05.12: «аренду указываем 2 раза» and «добавь в форму оплаты переезд».
test('a rented home takes its company and rent once; a move inside the month is billed from three readings', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })

  // The form: the rent amount is required, the company and the rent day come with the home.
  await app.at('/capital', { width: 1280 })
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="property"]')
  await app.waitFor(`return document.querySelector('[data-property-fields]') !== null`, 'the property fields')
  await app.click('[data-property-kind="flat"]')
  await app.type('#new-account-name', 'Bill move home')
  await app.click('[data-property-rented] [role="switch"]')
  await app.waitFor(`return document.querySelector('[data-new-property-rent]') !== null`, 'the rent fields')
  await app.click('[data-new-account-save]')
  await app.waitFor(
    `return document.querySelector('#new-property-rent[aria-invalid="true"]') !== null`,
    'the rent error',
  )
  await app.click('#new-property-company')
  await app.click('[data-overlay="contact-select"] [data-contact-pick="mock-contact-oleg"]')
  await app.type('#new-property-rent', '20000')
  await app.click('#new-property-rent-day')
  await app.click('[data-day-grid] [data-day="31"]')
  await app.click('[data-new-account-save]')
  await app.waitFor(
    `return document.querySelector('[data-rent-card] [data-rent-row="contract"]') !== null`,
    'the home page with its rent',
  )

  const { storeId, contactId, rent } = await app.page.eval<{
    storeId: string
    contactId: string | null
    rent: UtilityItem
  }>(
    `${CALL}
    const store = (await call('list_stores')).find((row) => row.name === 'Bill move home')
    const rent = (await call('list_utility_items')).find((row) => row.property_id === store.id && 'housing' in row.kind)
    return { storeId: store.id, contactId: store.contact_id, rent }`,
  )
  expect(contactId).toBe('mock-contact-oleg')
  expect(rent.kind).toMatchObject({ housing: { amount: '20000', due_day: 31 } })

  await app.at(`/stores/${storeId}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-rent-card]') !== null`, 'the rent card')
  // Owner 18.12, every fact once: the rent a month is the header figure and the month block's rent line, the card
  // keeps the contract; no pay or move button on it.
  expect((await app.text('[data-account-rent-figure]')).replace(/\s+/g, '')).toContain('20000')
  expect(await app.exists('[data-rent-card] [data-rent-pay], [data-rent-card] [data-rent-move]')).toBe(false)
  // No meter yet: «Переезд» is in the «⋯» of the rent line, the one place for a home without meters.
  await app.waitFor(
    `return document.querySelector('[data-rent-month-row] [data-rent-menu] button') !== null`,
    'the rent line',
  )
  await app.click('[data-rent-month-row] [data-rent-menu] button')
  await app.clickText('[role="menuitem"]', '^Переезд$')
  await app.waitFor(`return document.querySelector('[data-rent-move-credit-value]') !== null`, 'the move dialog')
  await app.page.eval(`history.back(); return true`)
  await app.waitFor(`return document.querySelector('[data-rent-move-credit-value]') === null`, 'the move dialog closed')

  // The month sheet: a move turns every meter into «было → при выезде», «при въезде → сейчас».
  const { meterId, previous } = await app.page.eval<{ meterId: string; previous: string }>(`${CALL}
    const { previousPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    const wallet = (await call('list_stores')).find((row) => row.kind !== 'property' && !row.archived && !row.parent_id)
    const meter = await call('create_utility_item', { input: {
      name: 'Move свет', active: true, kind: { metered: { unit: 'кВт·ч', tariff: '6', formula: null, zones: [] } },
      currency: 'thb', property_id: '${storeId}', store_id: wallet.id, category: 'utilities',
    } })
    await call('add_meter_reading', { input: { item_id: meter.id, value: '100', period: shiftPeriod(previousPeriodOf(new Date()), -1) } })
    await queryClient.invalidateQueries()
    return { meterId: meter.id, previous: previousPeriodOf(new Date()) }`)

  // A rent added today owes nothing for the month before it (walk 19.12, B8): that month bills the meter alone.
  await app.at(`/stores/${storeId}?bill=${previous}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('${SHEET} [data-month-row="${meterId}"]') !== null`, 'the meter row')
  expect(await app.exists(`${SHEET} [data-month-row="${rent.id}"]`)).toBe(false)
  await app.click(`${SHEET} [data-month-move-on] [role="switch"]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-move-readings]') !== null`,
    'the move readings',
  )
  await app.click(`${SHEET} #month-move-day`)
  await app.click('[data-day-grid] [data-day="10"]')
  await app.type(`${SHEET} input[aria-label="Move свет, при выезде"]`, '130')
  await app.type(`${SHEET} input[aria-label="Move свет, при въезде"]`, '500')
  await app.type(`${SHEET} input[aria-label="Move свет, сейчас"]`, '520')
  // (130 - 100) + (520 - 500) = 50 kWh at 6.
  await app.waitFor(
    `return document.querySelector('${SHEET} input[aria-label$="Move свет»"]')?.value.includes('300')`,
    'the amount of both rooms',
  )
  await app.screenshot('bill-move-sheet-1280')
  await app.click(`${SHEET} [data-month-pay]`)
  await app.waitFor(
    `return document.querySelector('${SHEET} [data-month-row="${meterId}"] [data-month-paid]') !== null`,
    'paid',
  )

  const line = await app.page.eval<UtilityBillLine>(`${CALL}
    const { previousPeriodOf } = await import('/src/shared/lib/utility-period.ts')
    const bill = await call('get_utility_bill', { propertyId: '${storeId}', period: previousPeriodOf(new Date()) })
    return bill.lines.find((entry) => entry.item.id === '${meterId}')`)
  expect(Number(line.paid)).toBe(300)
  expect(line.split).toMatchObject({ out: '30', restart: '20', was: '100' })
})
