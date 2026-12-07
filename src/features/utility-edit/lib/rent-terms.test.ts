import { describe, expect, it } from 'vitest'

import {
  contractEndDefault,
  depositSettledDefault,
  emptyRentTerms,
  hasDeposit,
  homeChanged,
  rentCurrencyDefault,
  rentItemInput,
  rentTermsErrors,
  rentTermsOf,
} from './rent-terms'

const rent = (extra: Record<string, unknown> = {}, item: Record<string, unknown> = {}) =>
  ({
    id: 'rent',
    name: 'Кондо',
    active: true,
    currency: 'thb',
    property_id: 'home',
    store_id: 'wallet',
    category: 'rent_mortgage',
    kind: {
      housing: {
        amount: '18000',
        deposit: '36000',
        due_day: 5,
        automation_id: 'auto',
        contract_from: '2026-09-01',
        contract_to: '2027-08-31',
        remind_days: 60,
        contact_id: null,
        ...extra,
      },
    },
    ...item,
  }) as unknown as UtilityItem
const home = (extra: Record<string, unknown> = {}) =>
  ({
    id: 'home',
    name: 'Кондо',
    contact_id: 'company',
    property: { category: 'flat', rented: true, address: 'Sukhumvit 24', area: '35', currency: 'thb' },
    ...extra,
  }) as unknown as Store

describe('rentCurrencyDefault', () => {
  it('takes the latest rent, then the budget, then the base currency', () => {
    expect(rentCurrencyDefault([rent()], 'rub', 'usd')).toBe('thb')
    expect(rentCurrencyDefault([], 'RUB', 'usd')).toBe('rub')
    expect(rentCurrencyDefault(undefined, null, 'usd')).toBe('usd')
  })
})

describe('contractEndDefault', () => {
  it('is a year later, less a day', () => {
    expect(contractEndDefault('2026-09-01')).toBe('2027-08-31')
    expect(contractEndDefault('2027-03-01')).toBe('2028-02-29')
    expect(contractEndDefault('')).toBe('')
  })
})

describe('rentTermsErrors', () => {
  it('requires the rent and its day only', () => {
    const errors = rentTermsErrors(emptyRentTerms('thb'))
    expect(errors.rentAmount).not.toBeNull()
    expect(errors.rentDueDay).not.toBeNull()
    expect(errors.rentDeposit).toBeNull()
    expect(errors.rentContractTo).toBeNull()
    expect(errors.rentArea).toBeNull()
  })

  it('refuses a contract that ends before it starts', () => {
    const draft = {
      ...emptyRentTerms('thb'),
      amount: '1',
      dueDay: 5,
      contractFrom: '2026-09-01',
      contractTo: '2026-08-01',
    }
    expect(rentTermsErrors(draft).rentContractTo).not.toBeNull()
  })
})

describe('rentTermsOf / rentItemInput', () => {
  it('reads every fact of a saved rent once and writes it back unchanged', () => {
    const draft = rentTermsOf(home(), rent(), 'usd')
    expect(draft).toEqual({
      amount: '18000',
      currency: 'thb',
      dueDay: 5,
      deposit: '36000',
      depositSettled: false,
      contractFrom: '2026-09-01',
      contractTo: '2027-08-31',
      remindDays: '60',
      contactId: 'company',
      storeId: 'wallet',
      address: 'Sukhumvit 24',
      area: '35',
    })
    const input = rentItemInput(home(), draft, rent())
    expect(input).toEqual({
      name: 'Кондо',
      active: true,
      currency: 'thb',
      property_id: 'home',
      store_id: 'wallet',
      category: 'rent_mortgage',
      kind: rent().kind,
    })
  })

  it('takes the company an older vault kept on the item', () => {
    expect(rentTermsOf(home({ contact_id: null }), rent({ contact_id: 'old' }), 'usd').contactId).toBe('old')
  })

  it('creates a rent with the home’s name, in the draft’s currency, without an automation', () => {
    const draft = { ...emptyRentTerms('thb'), amount: ' 18000 ', dueDay: 5 }
    const input = rentItemInput({ id: 'home', name: 'Кондо' }, draft)
    expect(input.name).toBe('Кондо')
    expect(input.currency).toBe('thb')
    expect(input.store_id).toBeNull()
    expect(input.kind).toEqual({
      housing: {
        amount: '18000',
        deposit: null,
        due_day: 5,
        automation_id: null,
        contract_from: null,
        contract_to: null,
        remind_days: 30,
        contact_id: null,
      },
    })
  })
})

describe('homeChanged', () => {
  it('is false for the draft of the saved home and true once a home fact differs', () => {
    const draft = rentTermsOf(home(), rent(), 'usd')
    expect(homeChanged(home(), draft)).toBe(false)
    expect(homeChanged(home(), { ...draft, address: 'Elsewhere' })).toBe(true)
    expect(homeChanged(home(), { ...draft, contactId: '' })).toBe(true)
    expect(homeChanged(home(), { ...draft, currency: 'usd' })).toBe(true)
  })

  it('leaves the currency of an owned home alone', () => {
    const owned = home({ property: { category: 'flat', address: 'Sukhumvit 24', area: '35', currency: 'rub' } })
    const draft = rentTermsOf(owned, rent(), 'usd')
    expect(draft.currency).toBe('thb')
    expect(homeChanged(owned, draft)).toBe(false)
  })
})

describe('the settled deposit', () => {
  const home = { id: 'home', name: 'Кондо' }
  const housing = (input: UtilityInput) => ('housing' in input.kind ? input.kind.housing : null)

  it('is stored only for a typed deposit that is switched as paid', () => {
    const draft = { ...emptyRentTerms('thb'), amount: '18000', dueDay: 5 }
    expect(housing(rentItemInput(home, { ...draft, deposit: '36000', depositSettled: true }))?.deposit_settled).toBe(
      true,
    )
    expect(housing(rentItemInput(home, { ...draft, deposit: '36000', depositSettled: false }))).not.toHaveProperty(
      'deposit_settled',
    )
    expect(housing(rentItemInput(home, { ...draft, deposit: '', depositSettled: true }))).not.toHaveProperty(
      'deposit_settled',
    )
  })

  it('counts a deposit only above zero', () => {
    expect(hasDeposit({ deposit: '36000' })).toBe(true)
    expect(hasDeposit({ deposit: ' 0 ' })).toBe(false)
    expect(hasDeposit({ deposit: '' })).toBe(false)
  })

  it('starts as paid for a contract that began before today', () => {
    expect(depositSettledDefault('2025-12-01', '2026-12-07')).toBe(true)
    expect(depositSettledDefault('2026-12-07', '2026-12-07')).toBe(false)
    expect(depositSettledDefault('', '2026-12-07')).toBe(false)
  })

  it('reads back from a saved rent', () => {
    const saved = rent({ deposit_settled: true })
    const store = {
      contact_id: null,
      property: { category: 'flat', address: '', area: null, currency: 'thb', rented: true },
    } as unknown as Store
    expect(rentTermsOf(store, saved, 'usd').depositSettled).toBe(true)
  })
})
