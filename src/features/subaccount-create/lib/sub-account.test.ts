import { describe, expect, it } from 'vitest'

import { subAccountInput, subAccountTemplates, takesCurrency } from './sub-account'

const sub = (sub_type: SubType, shape: BindingShapeName): SubTypeInfo => ({
  sub_type,
  shape,
  default_purpose: null,
  credit: false,
})
const kind = (name: StoreKind, subTypes: SubTypeInfo[]): WalletKindInfo => ({
  kind: name,
  presets: [],
  max_roots: null,
  user_creatable: true,
  crypto: false,
  default_purpose: 'everyday',
  sub_types: subTypes,
})
const catalog: WalletCatalog = {
  kinds: [
    kind('bank', [sub('card', 'asset'), sub('deposit', 'asset')]),
    kind('exchange', [sub('funding', 'market'), sub('pair', 'pair')]),
    kind('crypto', [sub('token', 'asset')]),
    kind('cash', [sub('pocket', 'asset')]),
  ],
  providers: [],
  property_presets: [],
}
const parent = { id: 'bank-1', kind: 'bank' } as Store

describe('sub-account templates', () => {
  it('offers the kind’s templates, without pairs', () => {
    expect(subAccountTemplates(catalog, 'bank').map((entry) => entry.sub_type)).toEqual(['card', 'deposit'])
    expect(subAccountTemplates(catalog, 'exchange').map((entry) => entry.sub_type)).toEqual(['funding'])
  })

  it('offers nothing under a crypto or cash wallet or an unknown kind', () => {
    expect(subAccountTemplates(catalog, 'crypto')).toEqual([])
    expect(subAccountTemplates(catalog, 'cash')).toEqual([])
    expect(subAccountTemplates(catalog, 'property')).toEqual([])
    expect(subAccountTemplates(undefined, 'bank')).toEqual([])
  })
})

describe('sub-account input', () => {
  it('binds a money template to its currency under the parent', () => {
    const input = subAccountInput(
      parent,
      { name: ' Вклад ', subType: 'deposit', currency: 'rub' },
      sub('deposit', 'asset'),
    )
    expect(input).toMatchObject({ name: 'Вклад', kind: 'bank', parent_id: 'bank-1', sub_type: 'deposit' })
    expect(input.binding).toEqual({ asset: expect.objectContaining({ symbol: 'RUB', chain: 'fiat' }) })
  })

  it('leaves a market template’s binding to the backend', () => {
    expect(takesCurrency(sub('funding', 'market'))).toBe(false)
    expect(
      subAccountInput(parent, { name: 'F', subType: 'funding', currency: 'USD' }, sub('funding', 'market')).binding,
    ).toBeNull()
  })
})
