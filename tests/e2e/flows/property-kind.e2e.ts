import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

/** «Добавить счёт › Имущество» with the kind picked and the name typed; the rest is up to the scenario. */
async function startProperty(app: App, kind: string, name: string) {
  await app.at('/capital', { width: 1280 })
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="property"]')
  await app.waitFor(`return document.querySelector('[data-property-fields]') !== null`, 'the property fields')
  await app.click(`[data-property-kind="${kind}"]`)
  await app.type('#new-account-name', name)
}

// Owner Q75: a car asks for its own fields, and its page shows the mileage with «Обновить пробег».
test('a new car shows its mileage on its page, and «Обновить пробег» saves a new one', async ({ app }) => {
  await app.unlock()
  await startProperty(app, 'car', 'Q75 car')
  await app.waitFor(`return document.querySelector('[data-property-car-model]') !== null`, 'the car fields')
  expect(await app.exists('[data-property-address]')).toBe(false)
  await app.type('#new-property-model', 'Skoda Octavia')
  await app.type('#new-property-mileage', '84200')
  await app.click('[data-new-account-save]')
  await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the new car page')

  const store = await app.page.eval<{ property?: { category: string; car?: { model: string } } } | null>(
    `${CALL} return (await call('list_stores')).find((store) => store.name === 'Q75 car') ?? null`,
  )
  expect(store?.property?.category).toBe('car')
  expect(store?.property?.car?.model).toBe('Skoda Octavia')
  await app.waitFor(
    `return document.querySelector('[data-vehicle-mileage]')?.textContent.includes('84')`,
    'the mileage',
  )
  expect(await app.text('[data-account-balance]')).toContain('Skoda Octavia')

  await app.click('[data-vehicle-mileage-update]')
  await app.type('#mileage-km', '85300')
  await app.click('[data-overlay="vehicle-mileage"] [data-form-dialog-submit]')
  await app.waitFor(
    `return document.querySelector('[data-vehicle-mileage]')?.textContent.includes('85')`,
    'the new mileage',
  )
})

// Owner Q74: a home's utilities live on its page; a new home offers them as the next step.
test('a new flat offers its utilities, and «Показания» opens over its page', async ({ app }) => {
  await app.unlock()
  await startProperty(app, 'flat', 'Q74 flat')
  await app.type('#new-property-address', 'Lenina 5')
  await app.click('[data-new-account-save]')
  // Owner 07.12: no «что дальше» step — the page opens with the utilities' empty state.
  await app.waitFor(`return document.querySelector('[data-property-utilities-add]') !== null`, 'the empty utilities')
  expect(await app.exists('[data-new-property-next]')).toBe(false)
  await app.click('[data-property-utilities-add]')
  await app.waitFor(
    `return location.pathname.startsWith('/stores/') && location.search.includes('item=new')`,
    'the home page',
  )
  await app.waitFor(`return document.querySelector('[data-overlay="utility"]') !== null`, 'the new item sheet')
  const id = await app.page.eval<string>(`return location.pathname.split('/').pop()`)
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-property-utilities-empty]') !== null`,
    '«Добавить коммунальные»',
  )

  await app.page.eval(`${CALL}
    await call('create_utility_item', { input: { name: 'Power', active: true, currency: 'rub', property_id: '${id}',
      store_id: null, category: 'utilities', kind: { metered: { unit: 'kWh', tariff: '6', formula: null, zones: [] } } } })
    ${REFRESH}
    return true`)
  await app.waitFor(
    `return document.querySelector('[data-property-utilities] [data-utility-month-block]') !== null`,
    'the bill',
  )
  await app.waitFor(
    `return document.querySelector('[data-property-utilities] [data-utility-row][data-state="noReading"]') !== null`,
    'the unread meter row',
  )
  await app.click('[data-property-utilities] [data-utility-readings]')
  await app.waitFor(`return document.querySelector('[data-overlay="utility-month"]') !== null`, 'the month sheet')
  expect(await app.page.eval<string>(`return location.pathname`)).toBe(`/stores/${id}`)
})
