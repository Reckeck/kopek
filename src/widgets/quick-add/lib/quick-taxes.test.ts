import { describe, expect, it } from 'vitest'

import { i18n } from '@/shared/config/i18n'

import { type PurchaseTaxDraft, draftFromTax, emptyTaxDraft, settleDrafts, taxesError, taxesOf } from './quick-taxes'

const draft = (patch: Partial<PurchaseTaxDraft>): PurchaseTaxDraft => ({ ...emptyTaxDraft(), ...patch })

describe('purchase tax drafts', () => {
  it('a percent line gets its amount from the total, an amount line gets its percent', () => {
    const [byPercent, byAmount] = settleDrafts(
      '107',
      [draft({ percent: '7' }), draft({ amount: '7', byPercent: false })],
      2,
    )
    expect(byPercent.amount).toBe('7')
    expect(byAmount.percent).toBe('7')
  })

  it('a blank line stays blank and is not sent', () => {
    expect(settleDrafts('100', [draft({})], 2)[0].amount).toBe('')
    expect(taxesOf('100', [draft({})], 2)).toEqual([])
  })

  it('sends the amount, the percent only when it was typed, and the trimmed label', () => {
    const lines = taxesOf(
      '107',
      [
        draft({ percent: '7', label: ' VAT ' }),
        draft({ kind: 'service_charge', basis: 'on_top', amount: '3', byPercent: false }),
      ],
      2,
    )
    expect(lines[0]).toEqual({ kind: 'vat', label: 'VAT', percent: '7', amount: '7', basis: 'included' })
    expect('percent' in lines[1]).toBe(false)
    expect(lines[1].amount).toBe('3')
  })

  it('a service charge starts on top, a tax inside the price', () => {
    expect(emptyTaxDraft('service_charge').basis).toBe('on_top')
    expect(emptyTaxDraft('vat').basis).toBe('included')
  })

  it('a stored line comes back typed the way it was', () => {
    expect(draftFromTax({ kind: 'vat', label: '', percent: '7', amount: '7', basis: 'included' }).byPercent).toBe(true)
    expect(draftFromTax({ kind: 'vat', label: '', amount: '7', basis: 'included' }).byPercent).toBe(false)
  })

  it('says what is wrong: a sum over the total, a bad or negative number; nothing when fine or empty', () => {
    expect(taxesError('36', [draft({ amount: '40', byPercent: false })], 2)).toBe(
      i18n.global.t('purchaseTax.overTotal'),
    )
    expect(taxesError('36', [draft({ percent: 'x' })], 2)).toBe(i18n.global.t('purchaseTax.number'))
    expect(taxesError('36', [draft({ amount: '-1', byPercent: false })], 2)).toBe(i18n.global.t('purchaseTax.negative'))
    expect(taxesError('36', [draft({ percent: '7' })], 2)).toBeNull()
    expect(taxesError('36', [], 2)).toBeNull()
  })
})
