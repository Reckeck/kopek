import { describe, expect, it } from 'vitest'

import { costState, splitsLoss, unsigned } from './payment-cost'

const dual = (paid: string, price?: string): Dual => ({ paid, ...(price ? { price } : {}) })
const cost = (over: Partial<PaymentCost>): PaymentCost => ({
  price: '1200',
  price_currency: 'thb',
  paid_asset: 'USDT',
  amount: '36.8',
  fee: '0',
  charged: '36.8',
  estimated: false,
  market: '33.3',
  fair: '36.04',
  loss: { total: dual('0.76', '25.4'), fee: dual('0'), rate: dual('0.76', '25.4'), percent: '2.1' },
  back: dual('0'),
  awaited: dual('0'),
  net: dual('36.8', '1225'),
  cashback_unrated: 0,
  ...over,
})

describe('costState', () => {
  it('is measured with a loss, a gain when the loss is negative', () => {
    expect(costState(cost({}))).toBe('measured')
    const gain = cost({
      loss: { total: dual('-0.5', '-16'), fee: dual('0'), rate: dual('-0.5', '-16'), percent: '-1.4' },
    })
    expect(costState(gain)).toBe('gain')
  })

  it('is estimated whatever else is known, and no-rate without a market', () => {
    expect(costState(cost({ estimated: true }))).toBe('estimated')
    expect(costState(cost({ market: undefined, loss: undefined }))).toBe('no-rate')
  })
})

describe('splitsLoss and unsigned', () => {
  it('names fee and rate only when both exist', () => {
    expect(splitsLoss(cost({}))).toBe(false)
    const both = cost({
      loss: { total: dual('1', '33'), fee: dual('0.4', '13'), rate: dual('0.6', '20'), percent: '2.7' },
    })
    expect(splitsLoss(both)).toBe(true)
  })

  it('drops the minus', () => {
    expect(unsigned('-16')).toBe('16')
    expect(unsigned('16')).toBe('16')
  })
})
