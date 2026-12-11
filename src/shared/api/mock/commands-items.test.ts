import { describe, expect, it } from 'vitest'

import { mockStores, mockTransactions, newStore } from './demo'
import { mock } from './dispatch'

const USDT: AssetIdent = { symbol: 'USDT', name: 'Tether', coingecko_id: 'tether', chain: 'ethereum', contract: null }
const refusal = async (run: () => Promise<unknown>) => {
  try {
    await run()
    return null
  } catch (error) {
    return error as { code: string; message: string }
  }
}

const payment = (storeId: string, items: PurchaseItem[], receipt?: ReceiptAmount) => ({
  input: {
    type: 'payment',
    common: {
      timestamp: '2026-11-05T09:00:00Z',
      comment: 'market',
      categories: ['groceries'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      receipt,
      items,
    },
    store_id: storeId,
    asset: USDT,
    amount: '36.80',
    fee: null,
    to: null,
    details: {},
  },
})

describe('purchase-items W1 in the mock, like the core', () => {
  const card = newStore('Биржа товары', 'exchange', '#facc15')
  mockStores.push(card)
  const thb = { amount: '1200', currency: 'thb' }

  it('keeps the lines with trimmed names and writes nothing when there are none', async () => {
    const stored = (await mock(
      'add_transaction',
      payment(
        card.id,
        [
          { title: ' Rice ', price: '800' },
          { title: '', price: '400' },
        ],
        thb,
      ),
    )) as Transaction
    if (!('payment' in stored)) throw new Error('not a payment')
    expect(stored.payment.meta.items).toEqual([
      { title: 'Rice', price: '800' },
      { title: '', price: '400' },
    ])
    const plain = (await mock('add_transaction', payment(card.id, []))) as Transaction
    if (!('payment' in plain)) throw new Error('not a payment')
    expect('items' in plain.payment.meta).toBe(false)
  })

  it('refuses a sum above the price and a zero price', async () => {
    const before = mockTransactions.length
    const over = payment(card.id, [{ title: '', price: '1200.01' }], thb)
    expect((await refusal(() => mock('add_transaction', over)))?.code).toBe('INVALID_INPUT')
    const paidOver = payment(card.id, [{ title: '', price: '40' }])
    expect((await refusal(() => mock('add_transaction', paidOver)))?.code).toBe('INVALID_INPUT')
    const zero = payment(card.id, [{ title: '', price: '0' }], thb)
    expect((await refusal(() => mock('add_transaction', zero)))?.code).toBe('INVALID_INPUT')
    expect(mockTransactions.length).toBe(before)
  })
})
