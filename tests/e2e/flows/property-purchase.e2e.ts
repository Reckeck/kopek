// Owner Q94 (29.11): «Создай в этой форме просто ссылку на операцию; если при создании было 0 — операция не
// создавалась, не нужно её и отображать». A property with a price gets its purchase operation — from a wallet or
// without a debit — the «Объект» card links to it, and an edit of the operation is what the card shows.
import { expect, test, type App } from '../harness/app'

const IPC = `const { call } = await import('/src/shared/api/ipc.ts');`
const PICKER = '[data-overlay="store-select"]'
const ROW = '[data-property-row="purchase"]'

async function startFlat(app: App, name: string, price: string) {
  await app.at('/capital', { width: 1280 })
  await app.click('[data-new-account]')
  await app.click('[data-new-account-kind="property"]')
  await app.waitFor(`return document.querySelector('[data-property-fields]') !== null`, 'the property fields')
  await app.click('[data-property-kind="flat"]')
  await app.type('#new-account-name', name)
  await app.type('#new-property-purchase-price', price)
}

/** The base-currency balance of the wallet named `name` (its own, without sub-accounts). */
async function balanceOf(app: App, name: string) {
  return app.page.eval<number>(`${IPC}
    const flat = (nodes) => nodes.flatMap((node) => [node, ...flat(node.children)])
    return Number(flat(await call('get_store_tree')).find((node) => node.store.name === ${JSON.stringify(name)}).own_base)`)
}

test('a flat bought from «Карта RUB» debits it, its card opens the purchase, an edit of the operation follows', async ({
  app,
}) => {
  await app.unlock()
  const before = await balanceOf(app, 'Карта RUB')
  await startFlat(app, 'Q94 flat', '3500000')
  await app.waitFor(`return document.querySelector('[data-new-property-purchase]') !== null`, 'the purchase choice')
  expect(await app.exists('[data-purchase-pay="none"][data-state="on"]')).toBe(true)
  expect(await app.exists('[data-new-property-purchase] [data-field-info]')).toBe(true)
  await app.click('[data-purchase-pay="wallet"]')
  expect(await app.exists('[data-new-property-purchase] [data-field-info]')).toBe(false)
  await app.click('#new-property-purchase-from')
  await app.waitFor(`return document.querySelector('${PICKER} [data-tree-row]') !== null`, 'the wallets')
  const picked = await app.page.eval<boolean>(
    `const row = [...document.querySelectorAll('${PICKER} [data-tree-row]')].find((entry) => entry.textContent.includes('Карта RUB'));
    row?.click(); return Boolean(row)`,
  )
  expect(picked).toBe(true)
  await app.waitFor(`return document.querySelector('${PICKER}') === null`, 'the wallet picked')
  await app.screenshot('q94-create-1280')
  await app.click('[data-new-account-save]')
  await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the property page')

  const id = await app.page.eval<string>(
    `${IPC} return (await call('list_stores')).find((store) => store.name === 'Q94 flat').id`,
  )
  expect(await balanceOf(app, 'Карта RUB')).toBeLessThan(before)

  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW}[data-purchase-tx]') !== null`, 'the purchase row')
  expect(await app.text(ROW)).toMatch(/3[\s,.]?500[\s,.]?000/)
  await app.screenshot('q94-card-1280')

  // «Вид» of «Общее»: the purchase is the operation's, so its fields give way to a link.
  expect(await app.exists('[data-property-row="kind"]')).toBe(false)
  await app.click('[data-account-kind-row]')
  await app.waitFor(`return document.querySelector('[data-property-edit-purchase]') !== null`, 'the purchase link')
  expect(await app.exists('#property-edit-purchase-price')).toBe(false)
  await app.click('[data-property-edit-purchase]')
  await app.waitFor(`return document.querySelector('[data-tx-card-edit]') !== null`, 'the purchase operation')
  await app.screenshot('q94-operation-1280')

  // The operation edited to 3 400 000: the card and the valuation read it.
  await app.click('[data-tx-card-edit]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="quick-add"] #quick-amount') !== null`,
    'the edit form',
  )
  await app.type('[data-overlay="quick-add"] #quick-amount', '3400000')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('[data-overlay="quick-add"]') === null`, 'the edit saved')
  await app.waitFor(
    `return /3[\\s,.]?400[\\s,.]?000/.test(document.querySelector('${ROW}')?.textContent ?? '')`,
    'the new price',
  )
  const bought = await app.page.eval<string>(
    `${IPC} return (await call('property_valuations', { storeId: ${JSON.stringify(id)} }))[0]?.purchase?.unit_price ?? ''`,
  )
  expect(Number(bought)).toBe(3400000)

  await app.screenshot('q94-edited-1280')
})

test('a flat with price 0 has no purchase operation and no purchase row', async ({ app }) => {
  await app.unlock()
  await startFlat(app, 'Q94 free flat', '0')
  // The choice keeps its place and waits for a price (rule 17).
  expect(await app.exists('[data-new-property-purchase][data-disabled]')).toBe(true)
  await app.click('[data-new-account-save]')
  await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the property page')
  const id = await app.page.eval<string>(
    `${IPC} return (await call('list_stores')).find((store) => store.name === 'Q94 free flat').id`,
  )
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-account-property]') !== null`, 'the property card')
  expect(await app.exists(ROW)).toBe(false)
})
