import { describe, expect, it } from 'vitest'

import {
  dealRate,
  gotAtRate,
  invertRate,
  isMarket,
  rateDeviation,
  rateInverted,
  readRate,
  shownRate,
  typedRate,
} from './exchange-rate'

describe('exchange rate math (Q81)', () => {
  it('reads a rate typed with a comma or a float from the price source, no drift', () => {
    expect(readRate('92,4')).toBe('92.4')
    expect(readRate('92.39999999999999')).toBe('92.4')
    expect(readRate('0')).toBeNull()
    expect(readRate('abc')).toBeNull()
    expect(readRate('')).toBeNull()
  })

  it('the deal rate is the given amount for one got unit', () => {
    expect(dealRate('45000', '480')).toBe('93.75')
    expect(dealRate('45000', '')).toBeNull()
    expect(dealRate('0', '480')).toBeNull()
  })

  it('what the given amount gets at a rate, rounded to the got currency', () => {
    expect(gotAtRate('45000', '93.75', 2)).toBe('480')
    expect(gotAtRate('30000', '92.4', 2)).toBe('324.68')
    expect(gotAtRate('0.1', '0.0000105', 8)).toBe('9523.80952381')
    expect(gotAtRate('', '92.4', 2)).toBe('')
    expect(gotAtRate('100', 'x', 2)).toBe('')
  })

  it('a small rate reads the other way round, 1 of the given currency', () => {
    expect(rateInverted('0.01082251')).toBe(true)
    expect(rateInverted('92.4')).toBe(false)
    expect(rateInverted(null)).toBe(false)
    expect(invertRate('92.4')).toBe('0.010822510823')
    expect(shownRate('0.010822510823', true)).toBe('92.4')
    expect(shownRate('93.75', false)).toBe('93.75')
  })

  it('a typed rate becomes the stored one: given per one got', () => {
    expect(typedRate('93,75', false)).toBe('93.75')
    expect(typedRate('92.4', true)).toBe('0.010822510823')
    expect(typedRate('0', false)).toBeNull()
  })

  it('the deviation from the market in percent, and whether it is the market', () => {
    expect(rateDeviation('93.75', '92.4')).toBe('1.5')
    expect(rateDeviation('91', '92.4')).toBe('-1.5')
    expect(rateDeviation('93.75', null)).toBeNull()
    expect(isMarket('92.41', '92.4')).toBe(true)
    expect(isMarket('93.75', '92.4')).toBe(false)
  })
})
