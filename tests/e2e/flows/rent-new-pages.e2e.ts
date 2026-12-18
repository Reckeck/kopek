import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** Picks files in the contract block of the open form: a page drawn as a PNG and a PDF. */
async function pickPages(app: App) {
  await app.page.eval(`
    const canvas = document.createElement('canvas')
    canvas.width = 300
    canvas.height = 400
    const draw = canvas.getContext('2d')
    draw.fillStyle = '#e9e6dd'
    draw.fillRect(0, 0, 300, 400)
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'))
    const picked = new DataTransfer()
    picked.items.add(new File([blob], 'page-1.png', { type: 'image/png' }))
    picked.items.add(new File(['%PDF-1.4'], 'contract.pdf', { type: 'application/pdf' }))
    const input = document.querySelector('[data-rent-pages] [data-pending-input]')
    input.files = picked.files
    input.dispatchEvent(new Event('change', { bubbles: true }))`)
  await app.waitFor(`return document.querySelectorAll('[data-rent-pages] li').length === 2`, 'two picked pages')
  await app.page.eval(`document.querySelector('[data-rent-pages]').scrollIntoView({ block: 'center' })`)
}

for (const width of [1280, 390] as const) {
  test(`a new rented home takes the contract pages in its form (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/capital', { width })
    await app.click('[data-new-account]')
    await app.click('[data-new-account-kind="property"]')
    await app.click('[data-property-kind="flat"]')
    await app.type('#new-account-name', `Квартира с договором ${width}`)
    await app.click('[data-property-rented] [role="switch"]')
    await app.type('#new-property-rent', '45000')
    await app.click('#new-property-rent-day')
    await app.click('[data-day-grid] [data-day="5"]')
    await pickPages(app)
    await app.screenshot(`rent-new-pages-create-${width}`)
    await app.click('[data-new-account-save]')
    await app.waitFor(
      `return document.querySelectorAll('[data-rent-card] [data-contract-page]').length === 2`,
      'both pages on the card',
    )
    await app.page.eval(`document.querySelector('[data-rent-card]').scrollIntoView({ block: 'center' })`)
    await app.screenshot(`rent-new-pages-card-${width}`)
  })
}

test('a rent added to a home keeps the page left in the list; a saved rent has no picker in its form', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const homeId = await app.page.eval<string>(`${CALL}
    const property = { category: 'flat', address: '', area: null, purchased_at: null, purchase_price: null, currency: 'thb', rented: true }
    const home = await call('create_store', { input: { kind: 'property', color: '', note: '', name: 'Съёмная', parent_id: null, property } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return home.id`)
  await app.at(`/stores/${homeId}`, { width: 1280 })
  await app.click('[data-rent-add]')
  await app.type('#rent-rent', '18000')
  await app.click('#rent-rent-day')
  await app.click('[data-day-grid] [data-day="5"]')
  await pickPages(app)
  await app.screenshot('rent-new-pages-dialog-1280')
  await app.click('[data-rent-pages] li:last-child button')
  await app.waitFor(`return document.querySelectorAll('[data-rent-pages] li').length === 1`, 'one page removed')
  await app.click('[data-overlay="utility"] [data-form-dialog-submit]')
  await app.waitFor(
    `return document.querySelectorAll('[data-rent-card] [data-contract-page]').length === 1`,
    'the page on the card',
  )
  await app.click('[data-rent-row="contract"]')
  await app.waitFor(`return document.querySelector('[data-rent-dialog]') !== null`, 'the dialog of the saved rent')
  expect(await app.exists('[data-rent-pages]')).toBe(false)
})
