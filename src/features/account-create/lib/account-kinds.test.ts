import { describe, expect, it } from 'vitest'

import { createStoreInput, NEW_ACCOUNT_KINDS } from './account-kinds'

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
