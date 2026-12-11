import { describe, expect, it } from 'vitest'

import { receiptCostInPaid, receiptEffectiveRate, receiptOverride, receiptSpread } from './receipt'

describe('receipt amount math', () => {
  it('counts the receipt only in its own currency', () => {
    const receipt = { amount: '1200', currency: 'thb' }
    expect(receiptOverride(receipt, 'THB')).toBe('1200')
    expect(receiptOverride(receipt, 'USD')).toBeNull()
    expect(receiptOverride(undefined, 'THB')).toBeNull()
  })

  it('the effective rate is receipt per paid unit', () => {
    expect(receiptEffectiveRate('36', '1200')).toBe('33.33333333')
    expect(receiptEffectiveRate('0', '1200')).toBeNull()
  })

  it('the spread is positive when the card is dearer than the market, and absent without a market', () => {
    expect(receiptSpread('33.33333333', '34')).toBe('2')
    expect(receiptSpread('35', '34')).toBe('-2.9')
    expect(receiptSpread('33.33', null)).toBeNull()
    // 1 200 THB for 35.20 USDT at 35.7143: worth 33.6, so 1.6 over it is 4.8 %, as the operation card says.
    expect(receiptSpread('34.09090909', '35.71428571')).toBe('4.8')
  })

  it('the cost of the gap in the paid asset', () => {
    expect(receiptCostInPaid('36', '1200', '34')).toBe('0.706')
    expect(receiptCostInPaid('36', '1200', null)).toBeNull()
  })
})
