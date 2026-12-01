import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

/** A car made through «Добавить счёт › Имущество», its page open; returns its id. */
async function newCar(app: App, name: string, width: 390 | 1280, price?: string): Promise<string> {
  await app.at('/capital', { width: 1280 })
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="property"]')
  await app.waitFor(`return document.querySelector('[data-property-fields]') !== null`, 'the property fields')
  await app.click('[data-property-kind="car"]')
  await app.type('#new-account-name', name)
  await app.waitFor(`return document.querySelector('[data-property-car-model]') !== null`, 'the car fields')
  await app.type('#new-property-mileage', '80000')
  if (price) await app.type('#new-property-purchase-price', price)
  await app.click('[data-new-account-save]')
  await app.waitFor(
    `return location.pathname.startsWith('/stores/') || document.querySelector('[data-new-property-next]') !== null`,
    'the new car saved',
  )
  const id = await app.page.eval<string>(
    `${CALL} return (await call('list_stores')).find((store) => store.name === ${JSON.stringify(name)}).id`,
  )
  await app.at(`/stores/${id}`, { width })
  await app.waitFor(`return document.querySelector('[data-vehicle-card]') !== null`, 'the car page')
  return id
}

// ADR 09, board «Vehicle service»: «Запись ТО» adds a log line with its mileage; no account = no operation.
for (const width of [390, 1280] as const) {
  test(`«Запись ТО» adds a line to «Обслуживание» at ${width}`, async ({ app }) => {
    await app.unlock()
    await newCar(app, `ADR09 car ${width}`, width)
    expect(await app.exists('[data-vehicle-log-empty]')).toBe(true)
    expect(await app.exists('[data-account-actions]')).toBe(false)
    await app.click('[data-vehicle-record-open]')
    await app.waitFor(`return document.querySelector('[data-vehicle-record]') !== null`, 'the service sheet')
    await app.type('#vehicle-record-work', 'ТО-4: масло')
    await app.type('#vehicle-record-km', '84200')
    await app.click('[data-overlay="vehicle-service-record"] [data-form-dialog-submit]')
    await app.waitFor(
      `return [...document.querySelectorAll('[data-vehicle-log-row]')].some((row) => row.textContent.includes('ТО-4'))`,
      'the log line',
    )
    expect(await app.text('[data-vehicle-log-row]')).toContain('84')
    expect(await app.text('[data-vehicle-mileage]')).toContain('84')
  })
}

// ADR 09: the ОСАГО keeps its price; «Скоро» shows it, and the ownership line counts it.
test('the ОСАГО shows its price under «Скоро» and keeps the reminder date', async ({ app }) => {
  await app.unlock()
  const id = await newCar(app, 'ADR09 osago', 1280)
  await app.page.eval(`${CALL}
    await call('vehicle_set_osago', { storeId: '${id}', osago: { amount: '9800', currency: 'rub', valid_to: '2027-12-14' } });
    ${REFRESH}`)
  await app.waitFor(
    `return document.querySelector('[data-vehicle-osago-row]')?.textContent.includes('9')`,
    'the ОСАГО price',
  )
  const store = await app.page.eval<{ property?: { car?: { osago_until?: string } } } | null>(
    `${CALL} return (await call('list_stores')).find((row) => row.id === '${id}') ?? null`,
  )
  expect(store?.property?.car?.osago_until).toBe('2027-12-14')
})

// Board «Revalue»: «Оценка» says what the new value does to the capital, saves a valuation and the inflation rule.
for (const width of [390, 1280] as const) {
  test(`«Оценка» saves a new value with «Расти с инфляцией» at ${width}`, async ({ app }) => {
    await app.unlock()
    const id = await newCar(app, `Revalue car ${width}`, width, '1000000')
    await app.click('[data-vehicle-revalue]')
    await app.waitFor(
      `return document.querySelector('[data-revalue-save]:not([disabled])') !== null`,
      'the valuation sheet',
    )
    await app.type('#revalue-amount', '1150000')
    await app.waitFor(
      `return document.querySelector('[data-revalue-hint]')?.textContent.includes('150')`,
      'the capital move',
    )
    await app.click('[data-revalue-inflation]')
    await app.click('[data-revalue-note-chip]')
    await app.type('#revalue-note', 'Авито, похожие')
    await app.screenshot(`revalue-${width}`)
    await app.click('[data-revalue-save]')
    await app.waitFor(`return document.querySelector('[data-revalue]') === null`, 'the sheet closed')
    const values = await app.page.eval<
      { valuations: { unit_price: string; note?: string }[]; rule: { pct_per_year: string | null } | null }[]
    >(`${CALL} return await call('property_valuations', { storeId: '${id}' })`)
    expect(values[0].valuations.at(-1)?.unit_price).toBe('1150000')
    expect(values[0].rule?.pct_per_year ?? null).toBeNull()
    expect(values[0].rule).not.toBeNull()
    expect(values[0].valuations.at(-1)?.note).toBe('Авито, похожие')
    await app.waitFor(
      `return document.querySelector('[data-property-row="valuation"] [data-valuation-note]')?.textContent.includes('Авито')`,
      'the note in the valuation history',
    )
  })
}
