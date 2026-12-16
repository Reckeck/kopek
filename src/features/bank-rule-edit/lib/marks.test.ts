import { describe, expect, it } from 'vitest'

import { dropMark, hasMark, markFits, putMark, runsOf, templateParts } from './marks'

const pieces = (...texts: string[]): BankPiece[] => texts.map((text) => ({ text, field: null }))
const draft = (): BankRuleDraft => ({
  kind: 'expense',
  title: pieces('Bank'),
  text: pieces('Paid', ' ', '20', ' ', 'RUB', '.', ' ', 'Test', ' ', 'Cafe', '.', ' ', '1111'),
  currency: null,
})
const marked = (value: BankRuleDraft) =>
  runsOf([...value.title, ...value.text]).flatMap((run) => (run.field ? [`${run.field}:${run.text}`] : []))

describe('marks', () => {
  it('a shop grows to the tapped word, a sum moves', () => {
    let next = putMark(draft(), 'text', 7, 'merchant')
    next = putMark(next, 'text', 9, 'merchant')
    next = putMark(next, 'text', 12, 'amount')
    next = putMark(next, 'text', 2, 'amount')
    expect(marked(next)).toEqual(['amount:20', 'merchant:Test Cafe'])
  })

  it('a shop does not swallow another mark: it moves instead', () => {
    let next = putMark(draft(), 'text', 2, 'amount')
    next = putMark(next, 'text', 0, 'merchant')
    expect(marked(putMark(next, 'text', 7, 'merchant'))).toEqual(['amount:20', 'merchant:Test'])
    expect(marked(putMark(next, 'title', 0, 'merchant'))).toEqual(['merchant:Bank', 'amount:20'])
  })

  it('a tap on a mark takes the whole run off and leaves the others', () => {
    let next = putMark(draft(), 'text', 7, 'merchant')
    next = putMark(next, 'text', 9, 'merchant')
    next = putMark(next, 'text', 12, 'mask')
    next = dropMark(next, 'text', 7)
    expect(marked(next)).toEqual(['mask:1111'])
    expect(hasMark(next, 'merchant')).toBe(false)
  })

  it('«changes» may stand in several places', () => {
    const next = putMark(putMark(draft(), 'text', 0, 'any'), 'text', 12, 'any')
    expect(marked(next)).toEqual(['any:Paid', 'any:1111'])
  })

  it('offers a mark only where it makes sense', () => {
    expect([markFits('amount', '1 250,50'), markFits('amount', 'Cafe')]).toEqual([true, false])
    expect([markFits('currency', '₽'), markFits('currency', 'руб.'), markFits('currency', 'Cafe')]).toEqual([
      true,
      true,
      false,
    ])
    expect([markFits('mask', '1111'), markFits('mask', '1 250')]).toEqual([true, false])
    expect([markFits('merchant', 'Cafe'), markFits('merchant', '.')]).toEqual([true, false])
  })

  it('a saved template splits into text and marks', () => {
    expect(templateParts('Paid {amount} {odd}').map((part) => part.field ?? part.text)).toEqual([
      'Paid ',
      'amount',
      ' ',
      '{odd}',
    ])
  })
})
