import { describe, expect, it } from 'vitest'

import { checkItems } from './check-items'
import { paidPrices } from './paid-prices'

const line = (price: string, discount?: string): PurchaseItem => ({
  title: '',
  price,
  ...(discount ? { discount } : {}),
})

describe('paid prices in the mock (item-discount), as kopek-money splits them', () => {
  it('a receipt discount is split by what the lines paid, the remainder on the largest', () => {
    expect(paidPrices([line('10'), line('10'), line('10.01')], '1')).toEqual(['9.67', '9.67', '9.67'])
    expect(paidPrices([line('1'), line('1'), line('1')], '1')).toEqual(['0.66', '0.67', '0.67'])
    expect(paidPrices([line('8', '2'), line('4')], '1')).toEqual(['5.4', '3.6'])
    expect(paidPrices([line('8', '2'), line('4')], null)).toEqual(['6', '4'])
    expect(paidPrices([line('3'), line('2')], '5')).toEqual(['0', '0'])
  })

  it('a discount above what it comes off is refused, the sum is counted after the discounts', () => {
    const meta = (items: PurchaseItem[], discount?: string) =>
      ({ items, items_discount: discount }) as unknown as TxMeta
    expect(() => checkItems('payment', { meta: meta([line('8', '9')]), amount: '10' })).toThrow()
    expect(() => checkItems('payment', { meta: meta([line('8')], '9'), amount: '10' })).toThrow()
    expect(() => checkItems('payment', { meta: meta([], '1'), amount: '10' })).toThrow()
    expect(() => checkItems('payment', { meta: meta([line('8', '1')], '1'), amount: '6' })).not.toThrow()
  })
})
