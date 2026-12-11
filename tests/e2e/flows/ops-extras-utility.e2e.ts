import { expect, test } from '../harness/app'
import { CALL, press, rightClick } from './ops-extras.helpers'

const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

/** A rent-like fixed item `name` on the demo's home; the home's id and the item's. */
const makeItem = (name: string) => `${CALL}
  const stores = await call('list_stores')
  const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
  const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived)
  const item = await call('create_utility_item', { input: {
    name: '${name}', active: true, kind: { static: { amount: '4200' } },
    currency: 'rub', property_id: property.id, store_id: wallet.id, category: 'utilities',
  } })
  ${REFRESH}
  return [property.id, item.id]`

// Piece 3 of the lost features: «Записать расход» of an item opens the operation form on the core's draft of the
// month's payment, and the item's sheet deletes it.
test("an item's row records its payment as a draft", async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const [propertyId] = await app.page.eval<[string, string]>(makeItem('Draft ЖКУ'))
  await app.at(`/stores/${propertyId}`, { width: 1280 })
  await app.waitFor(
    `return [...document.querySelectorAll('[data-utility-row]')].some((el) => el.textContent.includes('Draft ЖКУ'))`,
    'the item row',
  )
  await app.page.eval(
    `document.querySelectorAll('[data-utility-row]').forEach((el) => el.textContent.includes('Draft ЖКУ') && el.setAttribute('data-e2e-row', ''))`,
  )
  await rightClick(app, '[data-e2e-row]')
  await app.clickText('[role="menuitem"]', '^Записать расход')
  await app.waitFor(`return document.querySelector('[data-overlay="quick-add"]') !== null`, 'the operation form')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-overlay="quick-add"] input')].some((el) => el.value.replace(/\\s/g, '').startsWith('4200'))`,
    'the draft sum',
  )
  await app.screenshot('ops-extras-utility-draft-1280')
})

for (const width of [1280, 390] as const) {
  test(`an item's sheet deletes the item at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    const [propertyId, itemId] = await app.page.eval<[string, string]>(makeItem(`Del ЖКУ ${width}`))
    await app.at(`/stores/${propertyId}?item=${itemId}`, { width })
    await app.waitFor(`return document.querySelector('[data-utility-delete]') !== null`, 'the delete button')
    await app.screenshot(`ops-extras-utility-delete-${width}`)
    await press(app, '[data-utility-delete]')
    // The page under the sheet has its own «Удалить» (the account's), so the answer is the confirm's button.
    await app.waitFor(`return document.querySelector('[data-confirm-action]') !== null`, 'the question')
    await app.click('[data-confirm-action]')
    await app.waitFor(
      `${CALL} return !(await call('list_utility_items')).some((entry) => entry.id === '${itemId}')`,
      'the item is gone',
    )
    expect(await app.page.eval<boolean>(`return !location.search.includes('item=')`)).toBe(true)
  })
}
