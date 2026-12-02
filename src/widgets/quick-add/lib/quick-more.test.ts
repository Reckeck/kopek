import { describe, expect, it } from 'vitest'

import { emptyQuickForm, quickFormToInput } from '@/features/transaction-create'

import {
  applyMore,
  emptyQuickMore,
  filledMoreCount,
  moreContextOf,
  moreError,
  moreErrors,
  moreFieldsOf,
  receiptOf,
  taxBaseOf,
  taxesFieldError,
} from './quick-more'
import { receiptError } from './quick-receipt'
import { emptyTaxDraft } from './quick-taxes'
import { emptyWithheld } from './quick-withheld'

const rub: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const formOf = (kind: 'payment' | 'transfer' | 'convert') => ({
  ...emptyQuickForm(kind, 'a'),
  toStoreId: 'b',
  amount: '10',
  toAmount: '9',
  categories: ['food'],
})
const base = (kind: 'payment' | 'transfer' | 'convert') => quickFormToInput(formOf(kind), rub, rub)

describe('applyMore', () => {
  it('changes nothing when nothing is filled', () => {
    expect(applyMore(base('payment'), emptyQuickMore(), rub, formOf('payment'))).toMatchObject({ fee: null, to: null })
  })

  it('puts the fee, the payee and the property on an expense, never a network or hash', () => {
    const more = {
      ...emptyQuickMore(),
      fee: '1.5',
      payee: 'Cafe',
      propertyId: 'home',
      network: 'ethereum',
      txHash: ' 0xabc ',
    }
    const input = applyMore(base('payment'), more, rub, formOf('payment'))
    if (input.type !== 'payment') throw new Error('kind')
    expect(input.fee).toMatchObject({ amount: '1.5', asset: { symbol: 'RUB' } })
    expect(input.to).toEqual({ raw: 'Cafe' })
    expect(input.common.property_id).toBe('home')
    expect(input.details).toMatchObject({ network: null, tx_hash: null })
  })

  it('marks a transfer to a contact as a loan and leaves the payee out', () => {
    const more = { ...emptyQuickMore(), asDebt: true, payee: 'ignored' }
    const form = { ...emptyQuickForm('transfer', 'a'), amount: '10', toContactId: 'c1' }
    const input = applyMore(quickFormToInput(form, rub), more, rub, form)
    if (input.type !== 'transfer') throw new Error('kind')
    expect(input.debt).toBe('lend')
  })

  it('marks a transfer from a contact as borrowed', () => {
    const form = { ...emptyQuickForm('transfer', ''), toStoreId: 'b', amount: '10', fromContactId: 'c1' }
    const input = applyMore(quickFormToInput(form, rub), { ...emptyQuickMore(), asDebt: true }, rub, form)
    if (input.type !== 'transfer') throw new Error('kind')
    expect(input.debt).toBe('borrow')
  })

  it('leaves debt null for a wallet-to-wallet transfer', () => {
    const input = applyMore(base('transfer'), { ...emptyQuickMore(), asDebt: true }, rub, formOf('transfer'))
    if (input.type !== 'transfer') throw new Error('kind')
    expect(input.debt).toBeNull()
  })

  it('keeps an exchange to a fee and the property', () => {
    const input = applyMore(base('convert'), { ...emptyQuickMore(), fee: '2', asDebt: true }, rub, formOf('convert'))
    expect(input).toMatchObject({ type: 'convert', fee: { amount: '2' } })
  })
})

describe('moreFieldsOf and the wallets', () => {
  it('never offers a network: crypto operations come from the sync', () => {
    expect(moreFieldsOf('payment')).not.toContain('network')
    expect(moreFieldsOf('transfer', true)).not.toContain('network')
  })

  it('drops the fee for cash alone and the property when there is none', () => {
    const cash = moreContextOf(['cash'], false)
    expect(moreFieldsOf('payment', false, cash)).not.toContain('fee')
    expect(moreFieldsOf('payment', false, cash)).not.toContain('property')
    expect(moreFieldsOf('transfer', false, moreContextOf(['cash', 'bank'], true))).toEqual(['fee', 'property', 'files'])
    expect(moreFieldsOf('payment', false, moreContextOf([], true))).toContain('fee')
  })
})

describe('moreFieldsOf', () => {
  it('offers the event on an expense and the loan only beside a contact', () => {
    expect(moreFieldsOf('payment')).toContain('event')
    expect(moreFieldsOf('topup')).not.toContain('event')
    expect(moreFieldsOf('transfer')).not.toContain('debt')
    expect(moreFieldsOf('transfer', true)).toContain('debt')
  })
})

describe('filledMoreCount and moreError', () => {
  it('counts only the fields of the kind', () => {
    const more = { ...emptyQuickMore(), fee: '1', payee: 'x', asDebt: true }
    expect(filledMoreCount(more, 'payment')).toBe(2)
    expect(filledMoreCount(more, 'transfer')).toBe(1)
    expect(filledMoreCount(more, 'transfer', true)).toBe(2)
  })
  it('refuses a fee that is not a positive amount', () => {
    expect(moreError({ ...emptyQuickMore(), fee: '0' })).toBeTruthy()
    expect(moreError({ ...emptyQuickMore(), fee: '' })).toBeNull()
  })
})

describe('«По чеку» (receipt-tax-cashback M1)', () => {
  const payment = { ...emptyQuickMore(), receiptAmount: '1200', receiptCurrency: 'THB' }

  it('is a field of a payment only', () => {
    expect(moreFieldsOf('payment')).toContain('receipt')
    expect(moreFieldsOf('topup')).not.toContain('receipt')
    expect(moreFieldsOf('transfer')).not.toContain('receipt')
  })

  it('counts as a filled field and goes into the request with a lower-case currency', () => {
    expect(filledMoreCount(payment, 'payment')).toBe(1)
    expect(receiptOf(payment)).toEqual({ amount: '1200', currency: 'thb' })
    expect(receiptOf(emptyQuickMore())).toBeNull()
  })

  it('is written into a payment request and left out of any other kind', () => {
    const sent = applyMore(base('payment'), payment, rub, formOf('payment'))
    expect(sent.common.receipt).toEqual({ amount: '1200', currency: 'thb' })
    expect(applyMore(base('transfer'), payment, rub, formOf('transfer')).common.receipt).toBeUndefined()
    expect(applyMore(base('payment'), emptyQuickMore(), rub, formOf('payment')).common.receipt).toBeUndefined()
  })

  it('is checked before the save: a currency is needed and it is not the paid one', () => {
    expect(receiptError('payment', emptyQuickMore(), 'USDT')).toBeNull()
    expect(receiptError('payment', { ...payment, receiptCurrency: '' }, 'USDT')).not.toBeNull()
    expect(receiptError('payment', { ...payment, receiptCurrency: 'usdt' }, 'USDT')).not.toBeNull()
    expect(receiptError('payment', { ...payment, receiptAmount: '0' }, 'USDT')).not.toBeNull()
    expect(receiptError('payment', payment, 'USDT')).toBeNull()
    expect(receiptError('topup', { ...payment, receiptCurrency: '' }, 'USDT')).toBeNull()
  })
})

describe('«Налоги по чеку» (receipt-tax-cashback M3)', () => {
  const vat = { ...emptyTaxDraft(), percent: '25' }
  const withVat = { ...emptyQuickMore(), taxes: [vat] }

  it('is a field of a payment only and counts as filled with a line', () => {
    expect(moreFieldsOf('payment')).toContain('taxes')
    expect(moreFieldsOf('topup')).not.toContain('taxes')
    expect(filledMoreCount(withVat, 'payment')).toBe(1)
  })

  it('goes into the request as lines with the amount computed from the paid amount', () => {
    const sent = applyMore(base('payment'), withVat, rub, formOf('payment'))
    expect(sent.common.tax?.purchase).toEqual([
      { kind: 'vat', label: '', percent: '25', amount: '2', basis: 'included' },
    ])
    expect(applyMore(base('transfer'), withVat, rub, formOf('transfer')).common.tax).toBeUndefined()
  })

  it('measures the lines against the receipt amount when there is one', () => {
    const more = { ...withVat, receiptAmount: '1250', receiptCurrency: 'thb' }
    expect(taxBaseOf(more, '10', 'RUB')).toEqual({ total: '1250', places: 2 })
    const sent = applyMore(base('payment'), more, rub, formOf('payment'))
    expect(sent.common.tax?.purchase?.[0].amount).toBe('250')
  })

  it('an emptied list still sends an empty purchase so an edit clears the stored lines', () => {
    const sent = applyMore(base('payment'), emptyQuickMore(), rub, formOf('payment'))
    expect(sent.common.tax).toEqual({ purchase: [] })
  })

  it('is checked before the save: a sum over the total is an error', () => {
    const over = { ...emptyQuickMore(), taxes: [{ ...emptyTaxDraft(), amount: '99', byPercent: false }] }
    expect(taxesFieldError(formOf('payment'), over, 'RUB')).not.toBeNull()
    expect(taxesFieldError(formOf('payment'), withVat, 'RUB')).toBeNull()
    expect(taxesFieldError({ ...formOf('payment'), kind: 'topup' }, over, 'RUB')).toBeNull()
  })
})

describe('«Налог удержан» (receipt-tax-cashback M4)', () => {
  const income = { ...emptyQuickForm('topup', 'a'), amount: '87000', categories: ['salary'] }
  const sendIncome = (more: ReturnType<typeof emptyQuickMore>, form = income) =>
    applyMore(quickFormToInput(form, rub, rub), more, rub, form)
  const taxed = { ...emptyQuickMore(), withheld: { ...emptyWithheld(), amount: '13000' } }

  it('is a field of an income only and counts as filled with a value', () => {
    expect(moreFieldsOf('topup')).toContain('withheld')
    expect(moreFieldsOf('payment')).not.toContain('withheld')
    expect(filledMoreCount(taxed, 'topup')).toBe(1)
    expect(filledMoreCount(emptyQuickMore(), 'topup')).toBe(0)
  })

  it('goes into the request as the tax with its kind, the amount staying what arrived', () => {
    const sent = sendIncome({ ...taxed, withheld: { ...taxed.withheld, kind: 'dividend_tax' } })
    expect(sent.common.tax?.withheld).toEqual({ amount: '13000', kind: 'dividend_tax' })
    expect(sent.type === 'topup' && sent.amount).toBe('87000')
  })

  it('a typed gross sends the tax that follows what arrived', () => {
    const more = { ...emptyQuickMore(), withheld: { ...emptyWithheld(), gross: '100000', byGross: true } }
    expect(sendIncome(more).common.tax?.withheld?.amount).toBe('13000')
  })

  it('sends no tax side for nothing typed, and clears a stored tax when it is emptied', () => {
    expect(sendIncome(emptyQuickMore()).common.tax).toBeUndefined()
    const stored = { ...income, tax: { business: true, withheld: { amount: '1', kind: 'income_tax' as const } } }
    expect(sendIncome(emptyQuickMore(), stored).common.tax).toEqual({ business: true, withheld: undefined })
  })

  it('leaves a payment alone and is checked before the save', () => {
    const payment = formOf('payment')
    expect(applyMore(base('payment'), taxed, rub, payment).common.tax?.withheld).toBeUndefined()
    expect(moreErrors(income, taxed, 'RUB').withheld).toBeNull()
    const below = { ...emptyQuickMore(), withheld: { ...emptyWithheld(), gross: '100', byGross: true } }
    expect(moreErrors(income, below, 'RUB').withheld).not.toBeNull()
    expect(moreErrors(payment, below, 'RUB').withheld).toBeNull()
  })
})
