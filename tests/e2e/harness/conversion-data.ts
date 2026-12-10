import type { App } from './app'
import { makeCard } from './foreign-card'

/** One payment of a USDT card with a price in another currency; `none` is a currency the mock has no rate for. */
export interface CardPayment {
  comment: string
  amount: string
  price: string
  currency?: string
  estimated?: boolean
  cashback?: boolean
}

/** The second card of the report flows: an exchange account with 500 USDT, made like `makeCard` does. */
export async function makeSecondCard(app: App): Promise<string> {
  return app.page.eval<string>(
    `const { mockStores, mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     const { call } = await import('/src/shared/api/ipc.ts')
     const usdt = { symbol: 'USDT', name: 'USDT', coingecko_id: 'tether', chain: 'ethereum', contract: null, quote: 'USD' }
     let card = mockStores.find((store) => store.name === 'Travel Card')
     if (!card) {
       card = await call('create_store', { input: { kind: 'exchange', color: '#2f80ed', note: '', name: 'Travel Card', parent_id: null,
         opening: { asset: usdt, amount: '500' } } })
     }
     for (let at = mockTransactions.length - 1; at >= 0; at -= 1) {
       if (mockTransactions[at].payment?.store_id === card.id && /^cfx/.test(mockTransactions[at].payment.meta.comment)) mockTransactions.splice(at, 1)
     }
     return card.id`,
  )
}

/** A payment on the account `storeId` (a card of `makeCard` / `makeSecondCard`), dated now. */
export async function addCardPayment(app: App, storeId: string, spec: CardPayment) {
  await app.page.eval(
    `const spec = ${JSON.stringify(spec)}
     const { call } = await import('/src/shared/api/ipc.ts')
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
     const transaction = { type: 'payment', store_id: '${storeId}', asset: usdt, amount: spec.amount, fee: null, to: null,
       details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
       common: { timestamp: new Date().toISOString(), comment: spec.comment, categories: ['groceries'], flow_id: null, contact_id: null,
         price_usd: null, fx_override: null, price: null, price_currency: null,
         receipt: { amount: spec.price, currency, ...(spec.estimated ? { estimated: true } : {}) } } }
     if (spec.cashback) await call('add_purchase_with_cashback', { input: { transaction, cashback: { amount: '0.7', asset: usdt, store_id: '${storeId}', arrived: true } } })
     else await call('add_transaction', { input: transaction })
     return true`,
  )
}

export interface ConversionSeed {
  bybit: string
  travel: string
}

/**
 * The data of the report flows: two accounts, two price currencies, a gain, an estimate (with cashback) and a day without
 * a rate. Everything is dated now, so this month and this year both hold it.
 */
export async function seedConversion(app: App): Promise<ConversionSeed> {
  const bybit = await makeCard(app, { feePercent: '2', cashbackPercent: '2' })
  const travel = await makeSecondCard(app)
  await addCardPayment(app, bybit, { comment: 'cfx loss', amount: '35.2', price: '1200' })
  await addCardPayment(app, bybit, { comment: 'cfx gain', amount: '33', price: '1200' })
  await addCardPayment(app, bybit, {
    comment: 'cfx estimate',
    amount: '36.8',
    price: '1200',
    estimated: true,
    cashback: true,
  })
  await addCardPayment(app, bybit, { comment: 'cfx norate', amount: '36.8', price: '500', currency: 'none' })
  await addCardPayment(app, travel, { comment: 'cfx euro', amount: '110', price: '100', currency: 'eur' })
  await app.page.eval(
    `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries()
     // A page opened next must not draw the previous test's cached report (placeholder data) as if it were this one's.
     for (const key of ['conversion-report', 'transactions', 'payment-cost']) queryClient.removeQueries({ queryKey: [key] })
     return true`,
  )
  return { bybit, travel }
}
