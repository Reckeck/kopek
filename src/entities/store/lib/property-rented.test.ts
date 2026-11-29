import { describe, expect, it } from 'vitest'

import { emptyPropertyDraft, propertyDraftOf, propertyErrors, propertyFieldsOf, propertyInfoOf } from './property-draft'

const checks = { amount: (value: string) => (value ? 'bad' : null), whole: () => null }

describe('property fields per kind (Q100)', () => {
  it.each([
    ['flat', false, { rentable: true, address: true, area: true, payDay: true, purchase: true, car: false }],
    ['flat', true, { rentable: true, address: true, area: true, payDay: true, purchase: false, car: false }],
    ['land', false, { rentable: false, address: true, area: true, payDay: false, purchase: true, car: false }],
    ['land', true, { rentable: false, address: true, area: true, payDay: false, purchase: true, car: false }],
    ['car', false, { rentable: false, address: false, area: false, payDay: false, purchase: true, car: true }],
    ['car', true, { rentable: false, address: false, area: false, payDay: false, purchase: true, car: true }],
    ['other', false, { rentable: false, address: false, area: false, payDay: false, purchase: true, car: false }],
    ['other', true, { rentable: false, address: false, area: false, payDay: false, purchase: true, car: false }],
  ] as const)('%s rented=%s', (kind, rented, expected) => {
    expect(propertyFieldsOf(kind, rented)).toEqual(expected)
  })
})

describe('a rented home (Q100)', () => {
  const draft = () => ({
    ...emptyPropertyDraft('thb'),
    rented: true,
    address: 'Sukhumvit 11',
    purchasePrice: '100',
    purchasedAt: '2024-01-02',
  })

  it('saves no purchase and no revaluation, keeps the address', () => {
    const info = propertyInfoOf(draft(), {
      ...propertyInfoOf(emptyPropertyDraft('thb')),
      revalue: { pct_per_year: null, floor: null },
    })
    expect(info.rented).toBe(true)
    expect(info.purchase_price).toBeNull()
    expect(info.purchased_at).toBeNull()
    expect(info.revalue).toBeUndefined()
    expect(info.address).toBe('Sukhumvit 11')
    expect(propertyDraftOf(info, 'usd').rented).toBe(true)
  })

  it('skips the price check and is never set on another kind', () => {
    expect(propertyErrors({ ...draft(), purchasePrice: 'x' }, checks).purchasePrice).toBeNull()
    expect(propertyInfoOf({ ...draft(), category: 'car' }).rented).toBeUndefined()
  })

  it('«Другое» keeps a stored address it no longer shows', () => {
    const info = propertyInfoOf({ ...emptyPropertyDraft('thb', 'other'), address: 'old' })
    expect(info.address).toBe('old')
  })
})
