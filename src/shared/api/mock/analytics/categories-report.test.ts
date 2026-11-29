import { describe, expect, it } from 'vitest'

import { mockCategories, mockTransactionFrom } from '../ledger'
import { categories } from './categories-report'
import { whereReport } from './where'

const RUB: AssetIdent = { symbol: 'RUB', name: 'Russian Ruble', coingecko_id: null, chain: null, contract: null }

const payment = (amount: number, keys: string[]) =>
  mockTransactionFrom(
    {
      type: 'payment',
      common: {
        timestamp: '2026-11-05T09:00:00Z',
        comment: '',
        categories: keys,
        flow_id: null,
        contact_id: null,
        price_usd: null,
        fx_override: null,
        price: null,
        price_currency: null,
      },
      store_id: 'card',
      asset: RUB,
      amount: String(amount),
      fee: null,
      to: { raw: 'shop' },
      details: {} as KindDetails,
    } as TransactionInput,
    () => 1,
  )

const context = {
  transactions: [
    payment(100, ['groceries']),
    payment(30, ['water']),
    payment(20, ['water', 'bread']),
    payment(50, ['groceries', 'taxi']),
  ],
  categories: mockCategories,
  stores: [],
  priceOf: () => 1,
  currency: 'RUB',
}
const filter: ReportFilter = {
  scope: { store_ids: [], include_children: true },
  from: '2026-11',
  to: '2026-11',
  year: null,
  currency: null,
  real_terms: false,
}

describe('categories report by the counting rule', () => {
  const report = categories(context, ['2026-11'], filter)
  const daily = report.groups.find((block) => block.group === 'daily')
  const row = (key: string) => daily?.rows.find((entry) => entry.key === key)

  it('counts a parent once per operation with its subcategories', () => {
    expect(row('groceries')?.total).toBe('200')
    expect(row('water')?.total).toBe('50')
    expect(row('bread')?.total).toBe('20')
    expect(row('groceries')?.direct).toBe('150')
    expect(row('groceries')?.children_overlap).toBe(true)
  })

  it('puts the subcategories right after their parent', () => {
    const keys = daily?.rows.map((entry) => entry.key) ?? []
    expect(keys.slice(keys.indexOf('groceries'), keys.indexOf('groceries') + 3)).toEqual([
      'groceries',
      'water',
      'bread',
    ])
    expect(row('water')?.parent).toBe('groceries')
  })

  it('keeps the block total distinct and flags the overlap', () => {
    expect(daily?.total).toBe('200')
    expect(daily?.overlap).toBe(true)
    expect(report.top.every((entry) => !entry.parent)).toBe(true)
  })

  it('splits where-went spending by root, the row distinct', () => {
    const where = whereReport(context, ['2026-11'], filter)
    const spending = where.rows.find((entry) => entry.kind === 'spending')
    expect(spending?.value).toBe('200')
    expect(spending?.overlap).toBe(true)
    expect(spending?.items.find((item) => item.label === 'groceries')?.value).toBe('200')
    expect(spending?.items.find((item) => item.label === 'water')).toBeUndefined()
  })
})
