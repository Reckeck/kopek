// Q107: «Отменить» in the toast after «Изменить» of an operation puts the version before the edit back.
import { afterEach } from 'vitest'

import { connect, expect, test } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const DEMO = `const urlOf = (name) => performance.getEntriesByType('resource').map((entry) => entry.name).reverse().find((url) => url.includes(name)) ?? '/src/' + name
  const { mockStores, mockTransactions } = await import(urlOf('shared/api/mock/demo.ts'));`
const stored = (id: string) => `mockTransactions.find((tx) => tx.payment?.meta.id === '${id}')`
const amountOf = (id: string) => `${DEMO} return ${stored(id)}?.payment.amount ?? ''`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
  } finally {
    await app.close()
  }
})

test('an expense edited 900 → 1200 goes back to 900 by «Отменить»', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  const id = await app.page.eval<string>(`${DEMO} ${CALL}
    const card = mockStores.find((store) => store.name === 'Карта RUB')
    const common = { timestamp: new Date().toISOString(), comment: 'Q107 edit', categories: ['groceries'], flow_id: null,
      contact_id: null, price_usd: null, fx_override: null, price: null, price_currency: null }
    const tx = await call('add_transaction', { input: { type: 'payment', common, store_id: card.id, asset: ${RUB},
      amount: '900', fee: null, to: null, details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } } })
    return tx.payment.meta.id`)
  expect(await app.page.eval<string>(amountOf(id))).toBe('900')

  await app.page.eval(`${DEMO}
    const { txEditRequest } = await import(urlOf('features/transaction-create/lib/quick-request.ts'))
    const { openQuickAdd } = await import(urlOf('shared/lib/quick-add.ts'))
    openQuickAdd(txEditRequest(mockTransactions.find((tx) => tx.payment?.meta.id === '${id}')))
    return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} [data-quick-edit]') !== null`, 'the edit form')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-amount')?.value === '900'`, 'the stored amount')
  await app.type(`${DIALOG} #quick-amount`, '1200')
  await app.click('[data-quick-add-submit]')
  await app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the edit to close')
  expect(await app.page.eval<string>(amountOf(id))).toBe('1200')

  await app.clickText('[data-sonner-toast] button', '^(Отменить|Undo)$')
  await app.waitFor(`${DEMO} return ${stored(id)}?.payment.amount === '900'`, 'the amount back to 900')
  const kept = await app.page.eval<string>(
    `${DEMO} return JSON.stringify(mockTransactions.find((tx) => tx.payment?.meta.id === '${id}')?.payment.meta.categories)`,
  )
  expect(kept).toBe('["groceries"]')
})
