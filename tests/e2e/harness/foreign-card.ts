import type { App } from './app'

/** The account of the card-fx flows: a real exchange account with 500 USDT, made through `create_store` like the app does. */
export interface CardOptions {
  /** The conversion fee in percent, or none. */
  feePercent?: string
  /** The cashback rule in percent, or none. */
  cashbackPercent?: string
}

/**
 * Creates (once) the account «Bybit Card» held in USDT and sets its foreign-spend fee and cashback rule; its old
 * operations are cleared so every test starts from the same list. Returns the store id.
 */
export async function makeCard(app: App, options: CardOptions = {}): Promise<string> {
  return app.page.eval<string>(
    `const options = ${JSON.stringify(options)}
     const { mockStores, mockTransactions } = await import('/src/shared/api/mock/demo.ts')
     const { call } = await import('/src/shared/api/ipc.ts')
     const usdt = { symbol: 'USDT', name: 'USDT', coingecko_id: 'tether', chain: 'ethereum', contract: null, quote: 'USD' }
     let card = mockStores.find((store) => store.name === 'Bybit Card')
     if (!card) {
       card = await call('create_store', { input: { kind: 'exchange', color: '#f0b90b', note: '', name: 'Bybit Card', parent_id: null,
         opening: { asset: usdt, amount: '500' } } })
     }
     for (let at = mockTransactions.length - 1; at >= 0; at -= 1) {
       if (mockTransactions[at].payment?.store_id === card.id && /^cfx/.test(mockTransactions[at].payment.meta.comment)) mockTransactions.splice(at, 1)
     }
     await call('set_foreign_spend', { input: { store_id: card.id, ...(options.feePercent ? { setting: { fee_percent: options.feePercent } } : {}) } })
     await call('set_cashback_rule', { input: { store_id: card.id, ...(options.cashbackPercent ? { rule: { percent: options.cashbackPercent, excluded_categories: [], delay_days: 0 } } : {}) } })
     const { queryClient } = await import('/src/app/providers/query/index.ts')
     await queryClient.invalidateQueries()
     localStorage.setItem('quick-add.store', card.id)
     return card.id`,
  )
}
