import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
/** The demo's own module (the one the mock writes to), «Карта RUB» and its bank «Тинькофф». */
const DEMO = `const urlOf = (name) => performance.getEntriesByType('resource').map((entry) => entry.name).reverse().find((url) => url.includes(name)) ?? '/src/' + name
  const { mockStores, mockTransactions } = await import(urlOf('shared/api/mock/demo.ts'));`
const IDS = `${DEMO}
  const card = mockStores.find((store) => store.name === 'Карта RUB')
  return [card.id, card.parent_id]`
const between = (card: string, bank: string) => `${DEMO}
  const sides = (tx) => [tx.transfer.from.store, tx.transfer.to.store]
  return mockTransactions.filter((tx) => 'transfer' in tx && sides(tx).includes('${card}') && sides(tx).includes('${bank}')).length`

// Q104: a merge deletes the transfers between the two accounts, says so before, and «Отменить» puts all back.
test('a card merged into its bank loses the transfer to it, and undo brings both back', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  const [card, bank] = await app.page.eval<[string, string]>(IDS)
  await app.page.eval(`${CALL}
    const common = { timestamp: new Date().toISOString(), comment: 'Q104', categories: [], flow_id: null, contact_id: null,
      price_usd: null, fx_override: null, price: null, price_currency: null }
    await call('add_transaction', { input: { type: 'transfer', common, from: { store: '${card}' }, to: { store: '${bank}' },
      asset: ${RUB}, amount: '500', fee: null, network: null, tx_hash: null, debt: null } })
    return true`)
  expect(await app.page.eval<number>(between(card, bank))).toBe(1)

  await app.at(`/stores/${card}`, { width: 1280 })
  await app.click('[data-account-change]')
  await app.click('[data-change-way="merge"]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="store-select"] [data-tree-row]') !== null`,
    'the picker',
  )
  await app.clickText('[data-overlay="store-select"] [data-tree-row]', 'Тинькофф')
  await app.waitFor(
    `return /(переводов между этими счетами|between these accounts to delete): 1/.test(document.querySelector('[data-change-summary]')?.textContent ?? '')`,
    'the transfer to delete in the summary',
  )
  expect(await app.text('[data-change-summary]')).toMatch(/Можно отменить сразу после|You can undo it right after/)
  await app.screenshot('q104-merge-preview')
  await app.type('#account-change-confirm', 'Карта RUB')
  await app.click('[data-overlay="account-change"] button[type="submit"]')
  await app.waitFor(`${DEMO} return !mockStores.some((store) => store.id === '${card}')`, 'the card merged away')
  const looped = `${DEMO} return mockTransactions.filter((tx) => 'transfer' in tx && tx.transfer.from.store === tx.transfer.to.store).length`
  expect(await app.page.eval<number>(looped)).toBe(0)

  await app.clickText('[data-sonner-toast] button', '^(Отменить|Undo)$')
  await app.waitFor(`${DEMO} return mockStores.some((store) => store.id === '${card}')`, 'the card back')
  expect(await app.page.eval<number>(between(card, bank))).toBe(1)
})
