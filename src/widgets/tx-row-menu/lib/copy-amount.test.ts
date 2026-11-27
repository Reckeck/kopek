import { describe, expect, it } from 'vitest'

import { txCopyAmount } from './copy-amount'

const payment = (amount: string): Transaction =>
  ({
    payment: {
      meta: { id: 't1' },
      store_id: 's1',
      asset: { symbol: 'RUB', kind: 'fiat' },
      amount,
      price: null,
      fee: null,
    },
  }) as unknown as Transaction

describe('txCopyAmount', () => {
  it('copies a spending without its sign', () => {
    expect(txCopyAmount(payment('3420'))).toEqual({ amount: '3420', currency: 'RUB' })
  })

  it('has nothing to copy without a principal leg', () => {
    expect(txCopyAmount({ adjustment: { meta: { id: 'a' }, lines: [] } } as unknown as Transaction)).toBeNull()
  })
})
