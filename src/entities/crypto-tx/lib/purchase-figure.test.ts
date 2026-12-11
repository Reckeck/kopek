import { describe, expect, it } from 'vitest'

import { purchaseFigure } from './purchase-figure'

const row = { price: '1200', price_currency: 'THB', value: '36.5', currency: 'usd', refund: false }

describe('purchaseFigure', () => {
  it('leads with the price in the shop currency and keeps what the budget counts under it', () => {
    expect(purchaseFigure(row)).toEqual({
      main: { amount: '-1200', currency: 'THB' },
      under: { amount: '36.5', currency: 'usd' },
    })
  })

  it('says a refund with a plus', () => {
    expect(purchaseFigure({ ...row, value: '-61.4', refund: true })).toEqual({
      main: { amount: '1200', currency: 'THB' },
      under: { amount: '61.4', currency: 'usd' },
    })
  })

  it('says one sum once: the same currency, or only one of the two known', () => {
    expect(purchaseFigure({ ...row, currency: 'thb', value: '1200' }).under).toBeNull()
    expect(purchaseFigure({ ...row, price: undefined })).toEqual({
      main: { amount: '-36.5', currency: 'usd' },
      under: null,
    })
    expect(purchaseFigure({ ...row, price: undefined, value: undefined }).main).toBeNull()
  })
})
