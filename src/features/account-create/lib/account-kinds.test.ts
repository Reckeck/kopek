import { describe, expect, it } from 'vitest'

import { createStoreInput, kindShown, NEW_ACCOUNT_KINDS, openingDayError } from './account-kinds'

const kind = (id: string) => NEW_ACCOUNT_KINDS.find((info) => info.id === id) ?? NEW_ACCOUNT_KINDS[0]
const rub = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, contract: null } as unknown as AssetRef

describe('createStoreInput', () => {
  it('makes a bank with the opening sum in the chosen currency', () => {
    const input = createStoreInput(
      kind('card'),
      { name: ' Тинькофф Black ', amount: '52000', currency: 'rub', purpose: 'everyday' },
      rub,
    )
    expect(input).toMatchObject({
      name: 'Тинькофф Black',
      kind: 'bank',
      purpose: 'everyday',
      opening: { asset: rub, amount: '52000' },
    })
  })

  it('books no opening for zero or an empty sum', () => {
    expect(
      createStoreInput(kind('card'), { name: 'A', amount: '0', currency: 'rub', purpose: null }, rub).opening,
    ).toBeNull()
    expect(
      createStoreInput(kind('card'), { name: 'A', amount: '', currency: 'rub', purpose: null }, rub).opening,
    ).toBeNull()
  })

  it('keeps the chosen currency of a money account even at zero (Q72), none on other kinds', () => {
    const draft = { name: 'Krungthai', amount: '0', currency: 'thb', purpose: null }
    expect(createStoreInput(kind('card'), draft, rub)).toMatchObject({ currency: 'THB', opening: null })
    expect(createStoreInput(kind('cash'), draft, rub).currency).toBe('THB')
    expect(createStoreInput(kind('property'), draft, rub).currency).toBeUndefined()
    expect(createStoreInput(kind('loyalty'), draft, rub).currency).toBeUndefined()
  })

  it('never books an opening on property or a loan', () => {
    expect(
      createStoreInput(kind('property'), { name: 'Квартира', amount: '5', currency: 'rub', purpose: null }, rub),
    ).toMatchObject({
      kind: 'property',
      opening: null,
    })
    expect(
      createStoreInput(kind('loan'), { name: 'Ипотека', amount: '5', currency: 'rub', purpose: null }, rub).kind,
    ).toBe('liability')
  })
})

describe('«На дату» of the opening sum (Q97)', () => {
  const draft = { name: 'Карта', amount: '50000', currency: 'rub', purpose: null }

  it('books a past day at its local noon', () => {
    const input = createStoreInput(kind('card'), { ...draft, at: '2026-09-01' }, rub, '2026-11-29')
    expect(input.opening?.at).toBe(new Date('2026-09-01T12:00:00').toISOString())
    expect(input.opening).toMatchObject({ asset: rub, amount: '50000' })
  })

  it('leaves today or an empty day to the core (now)', () => {
    expect(
      createStoreInput(kind('card'), { ...draft, at: '2026-11-29' }, rub, '2026-11-29').opening?.at,
    ).toBeUndefined()
    expect(createStoreInput(kind('card'), { ...draft, at: '' }, rub, '2026-11-29').opening).not.toHaveProperty('at')
  })

  it('refuses a day ahead, under the field', () => {
    expect(openingDayError('2026-11-30', '2026-11-29')).toBe('newAccount.atFuture')
    expect(openingDayError('2026-11-29', '2026-11-29')).toBeNull()
    expect(openingDayError('2026-09-01', '2026-11-29')).toBeNull()
    expect(openingDayError('', '2026-11-29')).toBeNull()
  })
})

describe('kindShown', () => {
  const on = { advanced: false, business: false, property: false }

  it('offers property only while the «Имущество» module is on', () => {
    expect(kindShown(kind('property'), on)).toBe(false)
    expect(kindShown(kind('property'), { ...on, property: true })).toBe(true)
  })

  it('offers every other kind with the areas off', () => {
    const others = NEW_ACCOUNT_KINDS.filter((info) => info.id !== 'property')
    expect(others.every((info) => kindShown(info, on))).toBe(true)
  })
})
