import { describe, expect, it } from 'vitest'

import { accountRows } from './review-accounts'

const row = (name: string, base: string, native: NativeAmount[]): AccountSpending => ({
  store_id: `id-${name}`,
  name,
  base,
  native,
  mandatory: '0',
  flexible: base,
})

describe('accountRows', () => {
  it('shows the original amounts only when one is not in the base currency', () => {
    const rows = accountRows({
      currency: 'RUB',
      rows: [
        row('card', '1020000', [{ currency: 'RUB', amount: '1020000' }]),
        row('bybit', '214000', [{ currency: 'USDT', amount: '2640' }]),
        row('cash', '131000', [
          { currency: 'RUB', amount: '96000' },
          { currency: 'USD', amount: '380' },
        ]),
      ],
      skipped_no_rate: 0,
    })
    expect(rows.map((entry) => [entry.name, entry.native.length])).toEqual([
      ['card', 0],
      ['bybit', 1],
      ['cash', 2],
    ])
    expect(rows[1]).toMatchObject({ id: 'id-bybit', base: 214000, native: [{ currency: 'USDT', amount: 2640 }] })
  })

  it('compares the currency codes whatever their case', () => {
    const rows = accountRows({
      currency: 'rub',
      rows: [row('card', '10', [{ currency: 'RUB', amount: '10' }])],
      skipped_no_rate: 0,
    })
    expect(rows[0].native).toEqual([])
  })

  it('leaves out an account that paid nothing', () => {
    const rows = accountRows({ currency: 'RUB', rows: [row('idle', '0', [])], skipped_no_rate: 0 })
    expect(rows).toEqual([])
  })
})
