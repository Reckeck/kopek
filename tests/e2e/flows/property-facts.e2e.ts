import { expect, test } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
const into = (selector: string, block = 'start') =>
  `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: '${block}' }); return true`

// Owner 07.12 (accounts-rework W3): the price carries the currency, every row of «Объект» edits one fact, the
// valuations have their own card, no «что дальше» step.
for (const width of [390, 1280] as const) {
  test(`an owned flat: one price field, its page at once, a row edits one fact (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    const name = `W3 квартира ${width}`
    await app.at('/capital', { width })
    await app.click('[data-new-account]')
    await app.click('[data-new-account-kind="property"]')
    await app.waitFor(`return document.querySelector('[data-property-fields]') !== null`, 'the property fields')
    // The kind is asked before the name.
    const kindFirst = await app.page.eval<boolean>(
      `const tiles = document.querySelector('[data-property-kind="flat"]'); const name = document.querySelector('#new-account-name');
      return Boolean(tiles.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING)`,
    )
    expect(kindFirst).toBe(true)
    await app.click('[data-property-kind="flat"]')
    await app.type('#new-account-name', name)
    await app.type('#new-property-address', 'Ленина 5')
    expect(await app.exists('[data-new-property-currency]')).toBe(false)
    expect(await app.exists('[data-new-property-purchase][data-disabled]')).toBe(true)
    await app.type('#new-property-purchase-price', '3500000')
    await app.waitFor(
      `return document.querySelector('[data-new-property-purchase]:not([data-disabled])') !== null`,
      'the purchase choice live',
    )
    await app.screenshot(`w3-create-flat-${width}-a`)
    await app.page.eval(into('[data-new-account-save]', 'end'))
    await app.screenshot(`w3-create-flat-${width}-b`)
    await app.click('[data-new-account-save]')
    await app.waitFor(`return document.querySelector('[data-property-utilities-empty]') !== null`, 'the page')
    expect(await app.exists('[data-new-property-next]')).toBe(false)
    expect(await app.exists('[data-account-reconcile]')).toBe(false)
    await app.screenshot(`w3-page-flat-${width}-top`)

    await app.waitFor(`return document.querySelector('[data-property-row="address"]') !== null`, '«Объект»')
    expect(await app.exists('[data-property-row="kind"]')).toBe(false)
    await app.page.eval(into('[data-account-property]'))
    await app.screenshot(`w3-page-flat-${width}-object`)
    await app.click('[data-property-row="address"]')
    await app.waitFor(`return document.querySelector('[data-property-fact="address"]') !== null`, 'the address editor')
    expect(await app.exists('#property-fact-area')).toBe(false)
    await app.type('#property-fact-address', 'Ленина 7')
    await app.screenshot(`w3-fact-address-${width}`)
    await app.click('[data-overlay="property-fact"] [data-form-dialog-submit]')
    await app.waitFor(
      `return document.querySelector('[data-property-row="address"]')?.textContent.includes('Ленина 7')`,
      'the address saved',
    )

    // «Оценка»: a row opens that valuation, filled.
    await app.page.eval(
      `${IPC} const store = (await call('list_stores')).find((row) => row.name === ${JSON.stringify(name)});
      const values = await call('property_valuations', { storeId: store.id });
      await call('property_valuation_add', { input: { store_id: store.id, asset_key: values[0].asset_key, date: '2026-11-01', unit_price: '3700000', currency: values[0].currency, note: 'Оценщик' } });
      const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries(); return true`,
    )
    await app.waitFor(
      `return document.querySelector('[data-account-valuations] [data-valuation-note]')?.textContent.includes('Оценщик')`,
      'the valuation row',
    )
    expect(await app.exists('[data-account-property] [data-property-row="valuation"]')).toBe(false)
    await app.page.eval(into('[data-account-valuations]'))
    await app.screenshot(`w3-page-flat-${width}-valuations`)
    await app.click('[data-account-valuations] [data-property-row="valuation"]')
    await app.waitFor(`return document.querySelector('[data-revalue]') !== null`, 'the valuation sheet')
    expect(Number((await app.value('#revalue-amount')).replace(/\s/g, ''))).toBe(3700000)
    expect(await app.value('#revalue-note')).toBe('Оценщик')
  })

  test(`a car: the name comes from the model, papers have one place each (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/capital', { width })
    await app.click('[data-new-account]')
    await app.click('[data-new-account-kind="property"]')
    await app.click('[data-property-kind="car"]')
    await app.type('#new-property-model', `Kia Rio ${width}`)
    expect(await app.value('#new-account-name')).toBe(`Kia Rio ${width}`)
    await app.type('#new-property-purchase-price', '900000')
    await app.click('[data-new-account-save]')
    await app.waitFor(`return document.querySelector('[data-vehicle-soon]') !== null`, 'the car page')
    await app.screenshot(`w3-page-car-${width}-top`)
    await app.waitFor(`return document.querySelector('[data-property-row="model"]') !== null`, '«Объект»')
    expect(await app.text('[data-account-property]')).not.toContain('ОСАГО')
    expect(await app.exists('[data-property-row="kasko"]')).toBe(true)
    await app.page.eval(into('[data-account-property]'))
    await app.screenshot(`w3-page-car-${width}-object`)
    await app.click('[data-account-kind-row]')
    await app.waitFor(`return document.querySelector('[data-overlay="property-edit"]') !== null`, 'the kind dialog')
    expect(await app.exists('#property-edit-osago')).toBe(false)
    expect(await app.exists('#property-edit-kasko')).toBe(false)
  })
}
