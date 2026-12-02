import { describe, expect, it } from 'vitest'

import { amountsFromPercents, percentFromAmount, taxesFitTotal } from './purchase-tax'

const included = (percent: string): { percent: string; basis: TaxBasis } => ({ percent, basis: 'included' })
const onTop = (percent: string): { percent: string; basis: TaxBasis } => ({ percent, basis: 'on_top' })

describe('purchase tax math', () => {
  it('an included percent is a share of the total', () => {
    expect(amountsFromPercents('107', [included('7')], 2)).toEqual(['7'])
    expect(amountsFromPercents('36', [included('7')], 2)).toEqual(['2.36'])
  })

  it('an on-top percent is a share of the pre-tax subtotal, several add up and do not compound', () => {
    expect(amountsFromPercents('110', [onTop('10')], 2)).toEqual(['10'])
    expect(amountsFromPercents('117', [onTop('10'), onTop('7')], 2)).toEqual(['10', '7'])
  })

  it('an included and an on-top tax mix like the core', () => {
    expect(amountsFromPercents('120', [included('7'), onTop('10')], 2)).toEqual(['7.85', '10.91'])
  })

  it('rounds to the places asked and a bad percent gives null', () => {
    expect(amountsFromPercents('36', [included('7')], 0)).toEqual(['2'])
    expect(amountsFromPercents('36', [included('abc')], 2)).toEqual([null])
  })

  it('the percent comes back from the amount', () => {
    expect(percentFromAmount('107', '7', 'included', [])).toBe('7')
    expect(percentFromAmount('117', '10', 'on_top', ['7'])).toBe('10')
    expect(percentFromAmount('10', '10', 'included', [])).toBeNull()
  })

  it('the lines must fit the total', () => {
    expect(taxesFitTotal('36', ['2', '34'])).toBe(true)
    expect(taxesFitTotal('36', ['20', '17'])).toBe(false)
    expect(taxesFitTotal('36', ['x'])).toBe(false)
  })
})
