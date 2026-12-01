import type { QuickSaveInput } from '../model/use-quick-save'
import { describe, expect, it } from 'vitest'

import { withCashback } from './quick-cashback'

const booking: CashbackBooking = { amount: '1', asset: { symbol: 'USDT' } as AssetRef, store_id: 'card', arrived: true }
const common = {} as TxCommonInput
const payment = { type: 'payment', common } as TransactionInput

describe('a purchase saved with its cashback line', () => {
  it('wraps a plain payment', () => {
    expect(withCashback(payment, booking)).toEqual({ purchase: { input: payment, cashback: booking } })
  })

  it('leaves a payment without a line, and anything that is not a plain payment, as it was', () => {
    expect(withCashback(payment, null)).toBe(payment)
    const income = { type: 'topup', common } as TransactionInput
    expect(withCashback(income, booking)).toBe(income)
    const plan = { plan: {} } as unknown as QuickSaveInput
    expect(withCashback(plan, booking)).toBe(plan)
  })
})
