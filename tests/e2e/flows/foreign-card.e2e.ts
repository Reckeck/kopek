import { afterEach } from 'vitest'

import { connect, expect, test, type App, type Width } from '../harness/app'
import { makeCard } from '../harness/foreign-card'

// card-fx T7: «Во сколько обошлось» in the card of a payment with a price, and its row in the list.
afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { txDetailsTx } = await import('/src/shared/lib/tx-details.ts'); txDetailsTx.value = null; return true`,
    )
  } finally {
    await app.close()
  }
})

interface Spec {
  comment: string
  amount: string
  price: string
  currency?: string
  estimated?: boolean
  cashback?: boolean
}

/** One payment of a USDT card with the price in another currency; the currency 'none' is one the mock has no rate for. */
async function addPayment(app: App, spec: Spec) {
  await makeCard(app, { feePercent: '2', cashbackPercent: '2' })
  await app.page.eval(
    `const spec = ${JSON.stringify(spec)}
     const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     const { call } = await import('/src/shared/api/ipc.ts')
     const card = mockStores.find((store) => store.name === 'Bybit Card')
     let currency = spec.currency ?? 'thb'
     if (currency === 'none') {
       const { useSettingsStore } = await import('/src/shared/store/settings.ts')
       await useSettingsStore().loadCurrencies()
       for (const code of useSettingsStore().fiatCurrencies) {
         const got = await call('convert_amount', { input: { from: 'usdt', to: code, amount: '1', at: null } })
         if (got.amount === null) { currency = code; break }
       }
     }
     const usdt = { symbol: 'USDT', name: 'USDT', coingecko_id: 'tether', chain: 'ethereum', contract: null, quote: 'USD' }
     const transaction = { type: 'payment', store_id: card.id, asset: usdt, amount: spec.amount, fee: null, to: null,
       details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
       common: { timestamp: new Date().toISOString(), comment: spec.comment, categories: ['groceries'], flow_id: null, contact_id: null,
         price_usd: null, fx_override: null, price: null, price_currency: null,
         receipt: { amount: spec.price, currency, ...(spec.estimated ? { estimated: true } : {}) } } }
     if (spec.cashback) await call('add_purchase_with_cashback', { input: { transaction, cashback: { amount: '0.7', asset: usdt, store_id: card.id, arrived: true } } })
     else await call('add_transaction', { input: transaction })
     return true`,
  )
}

async function openCard(app: App, width: Width, comment: string) {
  await app.at('/money/operations', { width })
  await app.waitFor(`return document.querySelector('[data-tx-open]') !== null`, 'the rows')
  await app.page.eval(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     const { openTxDetails } = await import('/src/shared/lib/tx-details.ts')
     openTxDetails(mockTransactions.find((tx) => tx.payment?.meta.comment === '${comment}')); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-cost]') !== null`, 'the cost block')
  await app.waitFor(
    `return document.querySelector('[data-tx-card-cost]')?.dataset.costState !== undefined`,
    'the state',
  )
}

const STATES: Array<{ name: string; spec: Spec; state: string }> = [
  { name: 'measured', spec: { comment: 'cfx measured', amount: '35.2', price: '1200' }, state: 'measured' },
  { name: 'gain', spec: { comment: 'cfx gain', amount: '30', price: '1200' }, state: 'gain' },
  {
    name: 'estimated',
    spec: { comment: 'cfx estimated', amount: '36.8', price: '1200', estimated: true },
    state: 'estimated',
  },
  { name: 'norate', spec: { comment: 'cfx norate', amount: '36.8', price: '500', currency: 'none' }, state: 'no-rate' },
  {
    name: 'cashback',
    spec: { comment: 'cfx cashback', amount: '35.2', price: '1200', cashback: true },
    state: 'measured',
  },
]

for (const width of [1280, 390] as const) {
  for (const { name, spec, state } of STATES) {
    test(`${width}: the cost block, ${name}`, async ({ app }) => {
      await app.unlock({ locale: 'ru' })
      await addPayment(app, spec)
      await openCard(app, width, spec.comment)
      expect(
        await app.page.eval<string>(`return document.querySelector('[data-tx-card-cost]').dataset.costState`),
      ).toBe(state)
      expect(await app.text('[data-tx-card-amount]')).toMatch(/1\s?200|500/)
      expect(await app.text('[data-cost-charged]')).toContain('USDT')
      if (state === 'estimated') expect(await app.exists('[data-cost-fix]')).toBe(true)
      if (state === 'no-rate') expect(await app.exists('[data-cost-no-rate]')).toBe(true)
      if (state === 'gain') expect(await app.text('[data-cost-loss]')).toContain('Выгода')
      if (name === 'cashback') {
        await app.waitFor(
          `return document.querySelector('[data-tx-card-cashback-arrived]') !== null`,
          'the arrived cashback',
        )
        expect(await app.page.eval<number>(`return document.querySelectorAll('[data-tx-card-cashback]').length`)).toBe(
          1,
        )
        expect(await app.exists('[data-tx-card-cashback-arrived]')).toBe(true)
        expect(await app.exists('[data-cost-total]')).toBe(true)
      }
      await app.screenshot(`cfx-card-${name}-${width}`)
    })
  }

  test(`${width}: the list row shows the price with the charge under it`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await addPayment(app, STATES[0].spec)
    await app.at('/money/operations', { width })
    await app.waitFor(`return document.querySelector('[data-tx-price]') !== null`, 'the price in a row')
    expect(await app.text('[data-tx-price]')).toMatch(/1\s?200/)
    expect(await app.text('[data-tx-charged]')).toContain('USDT')
    await app.screenshot(`cfx-list-row-${width}`)
  })
}
