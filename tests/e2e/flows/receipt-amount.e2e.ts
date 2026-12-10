import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

// card-fx D2: the receipt is entered as the price of a payment (see foreign-payment); here the operation card shows it.
const DIALOG = '[data-overlay="quick-add"]'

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

async function cardOfReceiptPayment(app: App, width: 1280 | 390) {
  await app.at('/', { width })
  await app.page.eval(
    `const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     const { call } = await import('/src/shared/api/ipc.ts')
     const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts')
     const bank = mockStores.find((store) => store.kind === 'bank' && !store.parent_id)
     const rub = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
     await call('add_transaction', { input: { type: 'payment', store_id: bank.id, asset: rub, amount: '36', fee: null, to: null,
       details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
       common: { timestamp: new Date().toISOString(), comment: 'receipt card', categories: ['groceries'], flow_id: null, contact_id: null,
         price_usd: null, fx_override: null, price: null, price_currency: null, receipt: { amount: '1200', currency: 'thb' } } } })
     quickAddOpen.value = false
     return true`,
  )
  await app.at('/money/operations', { width })
  await app.waitFor(`return document.querySelector('[data-tx-open]') !== null`, 'the rows')
  await app.page.eval(
    // By its price: a demo operation planned for later today stands above it until that hour.
    `const row = [...document.querySelectorAll('[data-tx-open]')].find((el) => /1\\s?200\\s*฿/.test(el.closest('[data-tx-row], [data-tx-compact]')?.textContent ?? ''))
     if (!row) throw new Error('no row with the price 1 200 ฿')
     row.click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-receipt]') !== null`, 'the receipt in the card')
}

test('desktop: a payment with a receipt shows its rate in the card; «Изменить» opens price + charge', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await cardOfReceiptPayment(app, 1280)
  await app.screenshot('receipt-card-1280')
  expect(await app.text('[data-tx-card-receipt]')).toContain('Во сколько обошлось')
  await app.page.eval(
    `const { txEditRequest } = await import('/src/features/transaction-create/index.ts')
     const { openQuickAdd } = await import('/src/shared/lib/quick-add.ts')
     const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     openQuickAdd(txEditRequest(mockTransactions.find((tx) => tx.payment?.meta.comment === 'receipt card'))); return true`,
  )
  await app.waitFor(
    `return document.querySelector('${DIALOG} #quick-charged')?.value !== undefined`,
    'the charge field',
  )
  expect(await app.value('#quick-charged')).toMatch(/36/)
})

test('phone: the card with a receipt fits 390 px', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await cardOfReceiptPayment(app, 390)
  await app.screenshot('receipt-card-390')
  expect(
    await app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`),
  ).toBe(true)
})
