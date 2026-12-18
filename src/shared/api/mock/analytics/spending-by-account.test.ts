import { describe, expect, it } from 'vitest'

import { mockCategories, mockTransactionFrom } from '../ledger'
import { mockSpendingByAccount } from './spending-by-account'

const asset = (symbol: string): AssetIdent => ({
  symbol,
  name: symbol,
  coingecko_id: null,
  chain: null,
  contract: null,
})

const payment = (store: string, symbol: string, amount: number, key: string) =>
  mockTransactionFrom(
    {
      type: 'payment',
      common: {
        timestamp: '2026-11-05T09:00:00Z',
        comment: '',
        categories: [key],
        flow_id: null,
        contact_id: null,
        price_usd: null,
        fx_override: null,
        price: null,
        price_currency: null,
      },
      store_id: store,
      asset: asset(symbol),
      amount: String(amount),
      fee: null,
      to: { raw: 'shop' },
      details: {} as KindDetails,
    } as TransactionInput,
    () => 1,
  )

const stores = [
  { id: 'card', name: 'Card' },
  { id: 'wallet', name: 'Stable wallet' },
] as Store[]

const context = {
  transactions: [
    payment('card', 'USD', 100, 'groceries'),
    payment('card', 'USD', 40, 'utilities'),
    payment('wallet', 'USDT', 300, 'rent_mortgage'),
  ],
  categories: mockCategories,
  stores,
  priceOf: () => 1,
  currency: 'USD',
}

describe('mock spending by account', () => {
  const report = mockSpendingByAccount('2026-11', '2026-11', 'period', context)

  it('lists the wallets that paid, the biggest first, with their own currencies', () => {
    expect(report.rows.map((row) => [row.name, row.base])).toEqual([
      ['Stable wallet', '300'],
      ['Card', '140'],
    ])
    expect(report.rows[0].native).toEqual([{ currency: 'USDT', amount: '300' }])
    expect(report.rows[1].native).toEqual([{ currency: 'USD', amount: '140' }])
  })

  it('splits each wallet into mandatory and flexible', () => {
    expect(report.rows.map((row) => [row.mandatory, row.flexible])).toEqual([
      ['300', '0'],
      ['40', '100'],
    ])
  })

  it('is empty for months with nothing', () => {
    expect(mockSpendingByAccount('1999-01', '1999-02', 'period', context).rows).toEqual([])
  })
})
