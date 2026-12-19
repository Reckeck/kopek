import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

// Owner Q89: a flat in ฿, a meter priced by its own formula (the tariff left at 0) — «Сохранить» saves it in ฿.
test('a metered item with a formula saves on a property in THB and shows in ฿', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/capital', { width: 1280 })
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="property"]')
  await app.waitFor(`return document.querySelector('[data-property-fields]') !== null`, 'the property fields')
  await app.click('[data-property-kind="flat"]')
  await app.type('#new-account-name', 'Q89 flat')
  await app.type('#new-property-address', 'Rawai 502')
  await app.click('[data-new-account-save]')
  await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the home page')
  const id = await app.page.eval<string>(`${CALL}
    const store = (await call('list_stores')).find((entry) => entry.name === 'Q89 flat')
    const { mockStore } = await import('/src/shared/api/mock/tree.ts')
    const own = mockStore(store.id)
    own.currency = 'thb'
    if (own.property) own.property.currency = 'thb'
    ${REFRESH}
    return store.id`)

  await app.at(`/stores/${id}?item=new`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] #utility-name') !== null`,
    'the new item sheet',
  )
  await app.type('#utility-name', 'Электричество')
  await app.clickText('[data-utility-units] button', 'кВт·ч')
  expect(await app.value('#utility-unit')).toBe('кВт·ч')
  await app.click('#utility-mode')
  await app.clickText('[role="option"], [role="menuitemradio"], [data-option-picker-option], button', 'Своя формула')
  await app.waitFor(`return document.querySelector('#utility-formula') !== null`, 'the formula field')
  await app.type('#utility-formula', '(показание - предыдущее) * 4.5 * 10')
  await app.waitFor(
    `return document.querySelector('[data-utility-example]')?.textContent.includes('฿')`,
    'the check in ฿',
  )
  await app.click('[data-overlay="utility"] [data-wizard-save]')
  await app.waitFor(`return !location.search.includes('item=')`, 'the sheet to close')

  const saved = await app.page.eval<UtilityItem | null>(
    `${CALL} return (await call('list_utility_items')).find((item) => item.property_id === '${id}') ?? null`,
  )
  expect(saved?.currency).toBe('thb')
  expect(saved?.kind).toMatchObject({ metered: { tariff: '0', formula: '(показание - предыдущее) * 4.5 * 10' } })
  await app.waitFor(
    `return document.querySelector('[data-property-utilities] [data-utility-item]')?.textContent.includes('Электричество')`,
    'the item on the property',
  )
  await app.click('[data-property-utilities] [data-utility-item]')
  await app.waitFor(
    `return [...document.querySelectorAll('[role="dialog"]')].some((dialog) => dialog.textContent.includes('฿'))`,
    'the month bill in ฿',
  )
})

// Owner Q89: «157.50» typed as the unit is a price — refused under «Единица» with a hint about «Тариф».
test('a bare number as the unit is refused under the unit field', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    return (await call('list_stores')).find((entry) => entry.kind === 'property' && !entry.parent_id)?.id ?? ''`)
  await app.at(`/stores/${id}?item=new`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] #utility-name') !== null`,
    'the new item sheet',
  )
  await app.type('#utility-name', 'Свет')
  await app.type('#utility-unit', '157.50')
  await app.type('#utility-tariff', '6')
  await app.click('[data-overlay="utility"] [data-wizard-save]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"]')?.textContent.includes('цену укажите в «Тариф»')`,
    'the unit message',
  )
  expect(await app.page.eval<string>(`return document.activeElement?.id ?? ''`)).toBe('utility-unit')
})

// Owner Q92: «День оплаты» is picked on a calendar of days, the row reads «5-е число».
test('the rent due day is picked on the day grid and saved', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    return (await call('list_stores')).find((entry) => entry.kind === 'property' && !entry.parent_id)?.id ?? ''`)
  await app.at(`/stores/${id}?item=new`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] #utility-name') !== null`,
    'the new item sheet',
  )
  await app.clickText('[data-overlay="utility"] [role="radio"], [data-overlay="utility"] button', '^Аренда$')
  await app.type('#utility-name', 'Q92 rent')
  await app.type('#utility-amount', '15000')
  await app.click('#utility-due')
  await app.waitFor(`return document.querySelector('[data-day-grid] [data-day="5"]') !== null`, 'the day grid')
  await app.click('[data-day-grid] [data-day="5"]')
  await app.waitFor(`return document.querySelector('#utility-due')?.textContent.includes('5-е число')`, '«5-е число»')
  await app.click('[data-overlay="utility"] [data-wizard-save]')
  await app.waitFor(`return !location.search.includes('item=')`, 'the sheet to close')
  const saved = await app.page.eval<UtilityItem | null>(
    `${CALL} return (await call('list_utility_items')).find((item) => item.name === 'Q92 rent') ?? null`,
  )
  expect(saved?.kind).toMatchObject({ housing: { due_day: 5 } })
})
