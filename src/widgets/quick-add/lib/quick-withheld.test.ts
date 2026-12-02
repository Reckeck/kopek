import { describe, expect, it } from 'vitest'

import { i18n } from '@/shared/config/i18n'

import {
  type WithheldDraft,
  draftFromWithheld,
  emptyWithheld,
  settleWithheld,
  withheldError,
  withheldOf,
} from './quick-withheld'

const draft = (patch: Partial<WithheldDraft>): WithheldDraft => ({ ...emptyWithheld(), ...patch })

describe('withheld tax drafts', () => {
  it('a typed tax gives the gross and the rate from what arrived', () => {
    expect(settleWithheld('87000', draft({ amount: '13000' }))).toEqual({
      amount: '13000',
      gross: '100000',
      rate: '13',
    })
  })

  it('a typed gross gives the tax from what arrived and follows a changed net', () => {
    const typed = draft({ gross: '100000', byGross: true })
    expect(settleWithheld('87000', typed).amount).toBe('13000')
    expect(settleWithheld('80000', typed)).toEqual({ amount: '20000', gross: '100000', rate: '20' })
  })

  it('stays blank while the net or the typed side is blank, or the gross is below the net', () => {
    expect(settleWithheld('', draft({ amount: '5' }))).toEqual({ amount: '5', gross: '', rate: '' })
    expect(settleWithheld('100', draft({ gross: '90', byGross: true }))).toEqual({ amount: '', gross: '90', rate: '' })
    expect(settleWithheld('100', draft({}))).toEqual({ amount: '', gross: '', rate: '' })
  })

  it('sends the tax with its kind, and nothing for a blank or zero one', () => {
    expect(withheldOf('87000', draft({ amount: '13000', kind: 'dividend_tax' }))).toEqual({
      amount: '13000',
      kind: 'dividend_tax',
    })
    expect(withheldOf('87000', draft({}))).toBeNull()
    expect(withheldOf('87000', draft({ amount: '0' }))).toBeNull()
  })

  it('a stored tax comes back as typed by amount', () => {
    expect(draftFromWithheld({ amount: '130', kind: 'income_tax', rate: '13' })).toEqual(
      draft({ amount: '130', kind: 'income_tax' }),
    )
    expect(draftFromWithheld(undefined)).toEqual(emptyWithheld())
  })

  it('says what is wrong on save: not a number, negative, a gross below what arrived', () => {
    const t = i18n.global.t
    expect(withheldError('100', draft({}))).toBeNull()
    expect(withheldError('100', draft({ amount: '10' }))).toBeNull()
    expect(withheldError('100', draft({ amount: 'x' }))).toBe(t('withheld.number'))
    expect(withheldError('100', draft({ amount: '-1' }))).toBe(t('withheld.negative'))
    expect(withheldError('100', draft({ gross: '90', byGross: true }))).toBe(t('withheld.grossBelowNet'))
    expect(withheldError('100', draft({ gross: '110', byGross: true }))).toBeNull()
  })
})
