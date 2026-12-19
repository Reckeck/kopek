import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
/** A page of a contract as a PNG: a sheet with a few lines of text, drawn in the page. */
const PAGE_PNG = `
  const pagePng = (number) => {
    const canvas = document.createElement('canvas')
    canvas.width = 300
    canvas.height = 400
    const draw = canvas.getContext('2d')
    draw.fillStyle = '#e9e6dd'
    draw.fillRect(0, 0, 300, 400)
    draw.fillStyle = '#333'
    draw.font = 'bold 18px sans-serif'
    draw.fillText('ДОГОВОР АРЕНДЫ', 20, 40)
    draw.font = '14px sans-serif'
    for (const [line, text] of ['Страница ' + number, 'Срок: 01.09.2026 — 31.08.2027', 'Плата: 18 000 ฿ в месяц'].entries()) draw.fillText(text, 20, 80 + line * 28)
    return canvas.toDataURL('image/png').split(',')[1]
  }`
const PREPARE = `${CALL}${PAGE_PNG}
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
  const stores = await call('list_stores')
  const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
  const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived && !entry.parent_id)
  for (const old of (await call('list_utility_items')).filter((row) => row.property_id === property.id && 'housing' in row.kind)) await call('delete_utility_item', { id: old.id })
  const rent = (extra) => ({ name: 'Аренда', active: true, currency: 'thb', property_id: property.id, store_id: null, category: 'rent_mortgage',
    kind: { housing: { amount: '18000', deposit: '36000', due_day: 17, automation_id: null, contract_from: day(-300), contract_to: null, remind_days: 30, contact_id: null, ...extra } } })`

test('a rent contract: the term and two pages on the card, the viewer pages through them', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, itemId } = await app.page.eval<{ propertyId: string; itemId: string }>(`${PREPARE}
    const item = await call('create_utility_item', { input: rent({ contract_to: day(20) }) })
    for (const number of [1, 2]) {
      await call('add_attachment_file', { input: { owner: { kind: 'utility_item', id: item.id }, name: 'page-' + number + '.png', mime: 'image/png', data_base64: pagePng(number) } })
    }
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id }`)

  await app.at(`/stores/${propertyId}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-contract-until]') !== null`, 'the contract term')
  expect(await app.text('[data-rent-row="contract"]')).toContain('Договор')
  expect(
    await app.page.eval<string>(`return document.querySelector('[data-contract-until]').dataset.contractStatus`),
  ).toBe('soon')
  await app.waitFor(
    `return document.querySelectorAll('[data-rent-card] [data-contract-page] img').length === 2`,
    'two thumbnails',
  )
  await app.page.eval(`document.querySelector('[data-rent-card]').scrollIntoView({ block: 'center' })`)
  await app.screenshot('u45-card-1280')

  await app.click('[data-rent-card] [data-contract-page]')
  await app.waitFor(
    `return document.querySelector('[data-contract-viewer] [data-contract-image]') !== null`,
    'the viewer',
  )
  expect(await app.text('[data-contract-counter]')).toContain('стр. 1 из 2')
  expect(
    await app.page.eval<number>(`return document.querySelector('[data-contract-viewer]').offsetWidth`),
    'the viewer covers the whole window',
  ).toBe(1280)
  await app.screenshot('u45-viewer-1280')
  await app.click('[data-contract-next]')
  await app.waitFor(
    `return document.querySelector('[data-contract-counter]').textContent.includes('стр. 2 из 2')`,
    'page 2',
  )
  await app.press('ArrowLeft')
  await app.waitFor(
    `return document.querySelector('[data-contract-counter]').textContent.includes('стр. 1 из 2')`,
    'back to page 1',
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-contract-viewer]') === null`, 'the viewer closed')

  await app.at(`/stores/${propertyId}?item=${itemId}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] #rent-contract-to') !== null`,
    'the sheet dialog',
  )
  await app.screenshot('u45-sheet-1280')

  await app.at(`/stores/${propertyId}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-contract-until]') !== null`, 'the card on a phone')
  await app.page.eval(`document.querySelector('[data-rent-card]').scrollIntoView({ block: 'center' })`)
  await app.screenshot('u45-card-390')
  await app.click('[data-rent-card] [data-contract-page]')
  await app.waitFor(
    `return document.querySelector('[data-contract-viewer] [data-contract-image]') !== null`,
    'the viewer (phone)',
  )
  await app.screenshot('u45-viewer-390')
  await app.press('Escape')
  await app.at(`/stores/${propertyId}?item=${itemId}`, { width: 390 })
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] #rent-contract-to') !== null`,
    'the dialog (phone)',
  )
  await app.screenshot('u45-sheet-390')
})

test('the rent company: picked in the rent dialog, rent payments go through it, past ones are linked once', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, itemId, name } = await app.page.eval<{
    propertyId: string
    itemId: string
    name: string
  }>(`${PREPARE}
    const item = await call('create_utility_item', { input: rent({ contract_to: day(200) }) })
    const year = new Date().getFullYear()
    await call('pay_utility_bill', { input: { property_id: property.id, period: year + '-01', store_id: wallet.id, timestamp: null,
      lines: [{ item_id: item.id, amount: '18000', reading: null, reading_day: null, zone_readings: [] }] } })
    const water = await call('create_utility_item', { input: { name: 'Вода', active: true, kind: { static: { amount: '300' } }, currency: 'thb', property_id: property.id, store_id: null, category: 'utilities' } })
    await call('pay_utility_bill', { input: { property_id: property.id, period: year + '-01', store_id: wallet.id, timestamp: null,
      lines: [{ item_id: water.id, amount: '300', reading: null, reading_day: null, zone_readings: [] }] } })
    ${REFRESH}
    return { propertyId: property.id, itemId: item.id, name: property.name }`)

  await app.at(`/stores/${propertyId}`, { width: 1280 })
  // The card keeps the previous list while it refetches: the first test's rent must be gone before a row is clicked.
  await app.waitFor(
    `const { queryClient } = await import('/src/app/providers/query/index.ts')
    return (queryClient.getQueryData(['utilities']) ?? []).some((row) => row.id === ${JSON.stringify(itemId)})`,
    'the fresh rent in the card',
  )
  // Owner 07.12: the company is one field of the rent dialog, not a callout on the card.
  await app.waitFor(`return document.querySelector('[data-rent-row="company"]') !== null`, 'the company row')
  expect(await app.exists('[data-rent-company-offer]')).toBe(false)
  expect(await app.text('[data-rent-row="company"]')).toContain('Не указано')
  await app.click('[data-rent-row="company"]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="utility"] #rent-company') !== null`,
    'the rent dialog',
  )
  await app.click('#rent-company')
  await app.click('[data-overlay="contact-select"] [data-contact-pick="mock-contact-oleg"]')
  await app.screenshot('u45-company-pick-1280')
  await app.click('[data-overlay="utility"] [data-form-dialog-submit]')
  await app.waitFor(
    `return !document.querySelector('[data-rent-row="company"]').textContent.includes('Не указано')`,
    'the company linked',
  )
  const company = { id: 'mock-contact-oleg' }
  expect(name).toBeTruthy()

  await app.waitFor(`return document.querySelector('[data-rent-relink]') !== null`, 'the relink offer')
  expect(await app.text('[data-rent-relink]')).toContain('(2)')
  await app.screenshot('u45-company-linked-1280')
  await app.click('[data-rent-relink]')
  await app.waitFor(`return document.querySelector('[data-rent-relink]') === null`, 'the past payments linked')

  const names = await app.page.eval<(string | null)[]>(`${CALL}
    const year = new Date().getFullYear()
    await call('pay_utility_bill', { input: { property_id: ${JSON.stringify(propertyId)}, period: year + '-02',
      store_id: (await call('list_stores')).find((entry) => entry.kind !== 'property' && !entry.archived && !entry.parent_id).id, timestamp: null,
      lines: [{ item_id: ${JSON.stringify(itemId)}, amount: '18000', reading: null, reading_day: null, zone_readings: [] }] } })
    const { emptyTxFilter } = await import('/src/shared/lib/tx-filter.ts')
    const water = (await call('list_utility_items')).find((row) => row.name === 'Вода' && row.property_id === ${JSON.stringify(propertyId)})
    await call('pay_utility_bill', { input: { property_id: ${JSON.stringify(propertyId)}, period: year + '-03',
      store_id: (await call('list_stores')).find((entry) => entry.kind !== 'property' && !entry.archived && !entry.parent_id).id, timestamp: null,
      lines: [{ item_id: water.id, amount: '300', reading: null, reading_day: null, zone_readings: [] }] } })
    const rows = await call('list_transactions', { filter: emptyTxFilter({ contact_id: ${JSON.stringify(company.id)} }) })
    return rows.map((row) => row.payment?.meta.comment ?? null)`)
  // The contact is an existing one: only the home's payments are counted.
  expect(names.filter((entry) => entry === 'Аренда' || entry === 'Вода').sort()).toEqual([
    'Аренда',
    'Аренда',
    'Вода',
    'Вода',
  ])
})
