import { describe, expect, it } from 'vitest'

import {
  bankSiblings,
  depositNameError,
  depositPlaceErrors,
  freeName,
  nameTaken,
  depositPlaceTerms,
  emptyDepositPlace,
  newBankInput,
  newDepositInput,
} from './deposit-place'

const TODAY = '2026-12-07'
const bank = (id: string, children: string[] = []) =>
  ({
    store: { id, name: id, kind: 'bank' },
    children: children.map((name) => ({ store: { id: name, name }, children: [] })),
  }) as unknown as StoreTreeNode
const ROOTS = [bank('one', ['Накопительный', 'Накопительный 2']), bank('two')]
const MESSAGES = { tooLong: 'long', bankTaken: 'bank taken' }

describe('emptyDepositPlace', () => {
  it('preselects the only bank of the vault', () => {
    expect(emptyDepositPlace([bank('one')], TODAY).bank).toEqual({ bankId: 'one', fresh: false, name: '' })
  })

  it('leaves the bank to pick when there are several', () => {
    expect(emptyDepositPlace([bank('one'), bank('two')], TODAY).bank).toEqual({ bankId: '', fresh: false, name: '' })
  })

  it('starts with a new bank typed in place when the vault has none', () => {
    expect(emptyDepositPlace([], TODAY).bank).toEqual({ bankId: '', fresh: true, name: '' })
  })
})

describe('depositPlaceErrors', () => {
  const place = () => emptyDepositPlace([bank('one'), bank('two')], TODAY)

  it('requires a picked bank, or the name of a new one', () => {
    const draft = place()
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).bank).not.toBeNull()
    draft.bank = { bankId: '', fresh: true, name: '  ' }
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).bank).not.toBeNull()
    draft.bank.name = 'New bank'
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).bank).toBeNull()
    // A new bank may not repeat a top-level account (the core's R5): the message, not a toast.
    draft.bank.name = ' ONE '
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).bank).toBe('bank taken')
    draft.bank = { bankId: 'two', fresh: false, name: '' }
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).bank).toBeNull()
  })

  it('lets the rate wait and refuses one that is not a number', () => {
    const draft = place()
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).rate).toBeNull()
    draft.terms.rate = 'abc'
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).rate).not.toBeNull()
  })

  it('checks the term only of a «вклад»', () => {
    const draft = place()
    draft.terms.months = '0'
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).months).toBeNull()
    draft.subType = 'deposit'
    expect(depositPlaceErrors(draft, ROOTS, MESSAGES).months).not.toBeNull()
  })
})

describe('depositPlaceTerms', () => {
  it('has no terms until a rate is given, then the rate from today', () => {
    const draft = emptyDepositPlace([bank('one')], TODAY)
    expect(depositPlaceTerms(draft, TODAY)).toBeNull()
    draft.terms.rate = '16'
    expect(depositPlaceTerms(draft, TODAY)?.rates.map((period) => period.rate)).toEqual(['16'])
  })
})

describe('newDepositInput', () => {
  const draft = { ...emptyDepositPlace([bank('one')], TODAY), name: ' ', amount: '1000', currency: 'RUB' }

  it('makes a typed sub-account of the bank with its opening sum, named by the fallback', () => {
    const input = newDepositInput(draft, 'one', 'Накопительный', TODAY)
    expect(input).toMatchObject({
      name: 'Накопительный',
      kind: 'bank',
      parent_id: 'one',
      sub_type: 'savings',
      purpose: null,
    })
    expect(input.binding).toMatchObject({ asset: { symbol: 'RUB' } })
    expect(input.opening).toMatchObject({ amount: '1000' })
  })

  it('opens without an operation when nothing is there yet', () => {
    expect(newDepositInput({ ...draft, amount: '0' }, 'one', 'X', TODAY).opening).toBeNull()
    expect(newDepositInput({ ...draft, amount: '' }, 'one', 'X', TODAY).opening).toBeNull()
  })
})

describe('the opening day of a new deposit', () => {
  const draft = { ...emptyDepositPlace([bank('one')], TODAY), name: '', amount: '1000', currency: 'RUB' }

  it('is the day a «вклад» was opened when that is in the past', () => {
    const past = { ...draft, subType: 'deposit' as const, terms: { ...draft.terms, openedAt: '2026-09-01' } }
    const at = newDepositInput(past, 'one', 'X', TODAY).opening?.at
    expect(at && new Date(at).getMonth()).toBe(8)
    expect(at && new Date(at).getDate()).toBe(1)
  })

  it('is now for a «вклад» opened today and for a savings account, which has no opening day', () => {
    expect(newDepositInput({ ...draft, subType: 'deposit' }, 'one', 'X', TODAY).opening?.at).toBeUndefined()
    const savings = { ...draft, terms: { ...draft.terms, openedAt: '2026-09-01' } }
    expect(newDepositInput(savings, 'one', 'X', TODAY).opening?.at).toBeUndefined()
  })
})

describe('names under a bank', () => {
  it('takes a name ignoring case and surrounding spaces', () => {
    expect(nameTaken(['Накопительный'], '  накопительный ')).toBe(true)
    expect(nameTaken(['Накопительный'], 'Вклад')).toBe(false)
  })

  it('gives the first free default: the base, then «base 2», «base 3»…', () => {
    expect(freeName([], 'Накопительный')).toBe('Накопительный')
    expect(freeName(['накопительный'], 'Накопительный')).toBe('Накопительный 2')
    expect(freeName(['Накопительный', 'Накопительный 2'], 'Накопительный')).toBe('Накопительный 3')
    expect(freeName(['Накопительный 2'], 'Накопительный')).toBe('Накопительный')
  })

  it('competes with the sub-accounts of the picked bank; a new bank has none', () => {
    expect(bankSiblings(ROOTS, { bankId: 'one', fresh: false, name: '' })).toEqual(['Накопительный', 'Накопительный 2'])
    expect(bankSiblings(ROOTS, { bankId: 'two', fresh: false, name: '' })).toEqual([])
    expect(bankSiblings(ROOTS, { bankId: 'one', fresh: true, name: 'New' })).toEqual([])
  })

  it('refuses a typed name the bank already has and lets an empty one through', () => {
    const draft = { ...emptyDepositPlace([bank('one')], TODAY), name: '', amount: '', currency: 'RUB' }
    expect(depositNameError(draft, ['Накопительный'], 'taken')).toBeNull()
    expect(depositNameError({ ...draft, name: 'накопительный' }, ['Накопительный'], 'taken')).toBe('taken')
    expect(depositNameError({ ...draft, name: 'Другой' }, ['Накопительный'], 'taken')).toBeNull()
  })
})

describe('newBankInput', () => {
  it('is an everyday top-level bank in the deposit currency', () => {
    expect(newBankInput(' Tinkoff ', 'rub')).toMatchObject({
      name: 'Tinkoff',
      kind: 'bank',
      parent_id: null,
      purpose: 'everyday',
      currency: 'RUB',
    })
  })
})
