import { describe, expect, it } from 'vitest'

import { emptyTermsDraft, subAccountInput, subAccountTemplates, subAccountTerms, takesCurrency } from './sub-account'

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
const TODAY = '2026-11-29'
const terms = emptyTermsDraft(TODAY)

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
      { name: ' Вклад ', subType: 'deposit', currency: 'rub', terms },
      sub('deposit', 'asset'),
    )
    expect(input).toMatchObject({ name: 'Вклад', kind: 'bank', parent_id: 'bank-1', sub_type: 'deposit' })
    expect(input.binding).toEqual({ asset: expect.objectContaining({ symbol: 'RUB', chain: 'fiat' }) })
  })

  it('leaves a market template’s binding to the backend', () => {
    expect(takesCurrency(sub('funding', 'market'))).toBe(false)
    expect(
      subAccountInput(parent, { name: 'F', subType: 'funding', currency: 'USD', terms }, sub('funding', 'market'))
        .binding,
    ).toBeNull()
  })
})

describe('sub-account terms (Q69)', () => {
  it('starts a savings account at its rate from today', () => {
    const draft = {
      name: 'S',
      subType: 'savings' as const,
      currency: 'rub',
      terms: { ...terms, rate: '16', autoAccrue: true },
    }
    expect(subAccountTerms(draft, TODAY)).toEqual({
      rates: [{ from: TODAY, rate: '16' }],
      capitalization: 'monthly',
      opened_at: null,
      term_months: null,
      auto_accrue: true,
      pds: null,
    })
  })

  it('keeps the interest payout day only when it is not the 1st (Q110)', () => {
    const draft = (interestDay: InterestDay | null) => ({
      name: 'S',
      subType: 'savings' as const,
      currency: 'rub',
      terms: { ...terms, rate: '16', interestDay },
    })
    expect(subAccountTerms(draft({ day: 15 }), TODAY)?.interest_day).toEqual({ day: 15 })
    expect(subAccountTerms(draft(null), TODAY)).not.toHaveProperty('interest_day')
  })

  it('runs a deposit’s first rate from its opening, with its term; a ПДС keeps its co-financing', () => {
    const deposit = { ...terms, rate: '18,5', openedAt: '2026-11-01', months: '12' }
    expect(subAccountTerms({ name: 'D', subType: 'deposit', currency: 'rub', terms: deposit }, TODAY)).toMatchObject({
      rates: [{ from: '2026-11-01', rate: '18.5' }],
      opened_at: '2026-11-01',
      term_months: 12,
    })
    const window = { ...deposit, topupMonths: 1 }
    expect(
      subAccountTerms({ name: 'D', subType: 'deposit', currency: 'rub', terms: window }, TODAY)?.topup_months,
    ).toBe(1)
    expect(
      subAccountTerms({ name: 'D', subType: 'deposit', currency: 'rub', terms: deposit }, TODAY),
    ).not.toHaveProperty('topup_months')
    const pds = { ...terms, rate: '10', pdsFirst: '2026-01-15', bracket: 'mid' as const }
    expect(subAccountTerms({ name: 'P', subType: 'pds', currency: 'rub', terms: pds }, TODAY)?.pds).toEqual({
      first_contribution_at: '2026-01-15',
      income_bracket: 'mid',
    })
  })

  it('sets none without a rate or for a template without interest', () => {
    expect(subAccountTerms({ name: 'S', subType: 'savings', currency: 'rub', terms }, TODAY)).toBeNull()
    expect(
      subAccountTerms({ name: 'C', subType: 'card', currency: 'rub', terms: { ...terms, rate: '5' } }, TODAY),
    ).toBeNull()
  })
})
