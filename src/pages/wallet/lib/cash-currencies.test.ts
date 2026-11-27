import { describe, expect, it } from 'vitest'

import { fiatRef } from '@/shared/lib/asset-ref'

import { cashBreakdown } from './cash-currencies'

const position = (code: string, quantity: string, valueBase: string) =>
  ({ asset: fiatRef(code), quantity, value_base: valueBase }) as StorePosition

describe('cash breakdown', () => {
  it('lists the held currencies, biggest first', () => {
    const { held } = cashBreakdown([position('RUB', '12000', '130'), position('USD', '473', '473')], [])
    expect(held.map((row) => row.code)).toEqual(['USD', 'RUB'])
    expect(held[1]).toEqual({ code: 'RUB', quantity: '12000', valueBase: 130 })
  })

  it('folds the pockets of one currency into one row', () => {
    const { held } = cashBreakdown([position('USD', '100', '100'), position('usd', '50', '50')], [])
    expect(held).toEqual([{ code: 'USD', quantity: '150', valueBase: 150 }])
  })

  it('puts a currency spent to zero into the archive', () => {
    const breakdown = cashBreakdown([position('USD', '10', '10'), position('EUR', '0', '0')], ['eur', 'USD', 'GEL'])
    expect(breakdown.held.map((row) => row.code)).toEqual(['USD'])
    expect(breakdown.archived).toEqual(['EUR', 'GEL'])
  })
})
