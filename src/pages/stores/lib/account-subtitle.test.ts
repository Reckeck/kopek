import { describe, expect, it } from 'vitest'

import { accountKindLine, accountSubtitle } from './account-subtitle'

describe('accountSubtitle', () => {
  it('shows the kind and the sub-accounts', () => {
    expect(accountSubtitle('Тинькофф', 'Банк', null)).toBe('Банк')
    expect(accountSubtitle('Тинькофф', 'Банк', 'Субсчета: 2')).toBe('Банк · Субсчета: 2')
  })

  it('drops a kind that repeats the name', () => {
    expect(accountSubtitle('Наличные', 'Наличные', null)).toBe('')
    expect(accountSubtitle('наличные ', 'Наличные', 'Субсчета: 1')).toBe('Субсчета: 1')
  })
})

describe('accountKindLine', () => {
  const labels = { kind: 'Имущество', subType: '', category: 'Жильё' }
  const property = (info: Partial<PropertyInfo>) =>
    ({ kind: 'property', sub_type: null, property: { address: '', ...info } }) as Store

  it('says a home by its address and a car by its model, not by the class', () => {
    expect(accountKindLine(property({ address: ' ул. Ленина, 5 ' }), 0, labels)).toBe('ул. Ленина, 5')
    expect(
      accountKindLine(property({ car: { model: 'Kia Rio', year: 2019 } as CarInfo }), 0, {
        ...labels,
        category: 'Машина',
      }),
    ).toBe('Kia Rio · 2019')
  })

  it('falls back to the kind of property, never «Имущество»', () => {
    expect(accountKindLine(property({}), 0, labels)).toBe('Жильё')
  })

  it('says a sub-account by its template or nothing, never its parent kind', () => {
    const child = { kind: 'exchange', sub_type: 'futures', property: null } as Store
    expect(accountKindLine(child, 1, { kind: 'Биржа', subType: 'Futures', category: '' })).toBe('Futures')
    expect(accountKindLine({ ...child, sub_type: null }, 1, { kind: 'Биржа', subType: '', category: '' })).toBe('')
  })

  it('keeps the kind of any other top-level account', () => {
    expect(
      accountKindLine({ kind: 'bank', sub_type: null, property: null } as Store, 0, {
        kind: 'Банк',
        subType: '',
        category: '',
      }),
    ).toBe('Банк')
  })
})
