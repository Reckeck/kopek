import { describe, expect, it } from 'vitest'

import { itemAt, nextRates, rateInForce, samePrice } from './utility-rates'

const meter = (tariff: string, formula: string | null = null): UtilityKind => ({
  metered: { unit: 'kWh', tariff, formula, zones: [] },
})
const item = (kind: UtilityKind, rates?: UtilityRate[]): UtilityItem => ({
  id: 'power',
  name: 'Power',
  active: true,
  kind,
  currency: 'thb',
  property_id: 'flat',
  store_id: null,
  category: 'utilities',
  rates,
})

describe('utility rates', () => {
  it('starts a history from the chosen month, the old price from the beginning', () => {
    const rates = nextRates(item(meter('6')), meter('7'), '2026-03')
    expect(rates).toEqual([
      { from: '', tariff: '6', formula: null, amount: null },
      { from: '2026-03', tariff: '7', formula: null, amount: null },
    ])
    const priced = item(meter('7'), rates)
    expect(itemAt(priced, '2026-02').kind).toEqual(meter('6'))
    expect(itemAt(priced, '2026-04').kind).toEqual(meter('7'))
  })

  it('keeps the history for the same price and drops it for another kind of bill', () => {
    const rates = nextRates(item(meter('6')), meter('7'), '2026-03')
    expect(nextRates(item(meter('7'), rates), meter('7.0'), '2026-05')).toBe(rates)
    expect(nextRates(item(meter('7'), rates), { static: { amount: '10' } }, '2026-05')).toEqual([])
  })

  it('corrects the price in force without a month', () => {
    const rates = nextRates(item(meter('6')), meter('7'), '2026-03')
    expect(nextRates(item(meter('7'), rates), meter('8'), null).at(-1)).toEqual({
      from: '2026-03',
      tariff: '8',
      formula: null,
      amount: null,
    })
    expect(nextRates(item(meter('6')), meter('8'), null)).toEqual([])
  })

  it('compares prices by value', () => {
    expect(samePrice(meter('6'), meter('6.00'))).toBe(true)
    expect(samePrice(meter('6', ' '), meter('6'))).toBe(true)
    expect(samePrice(meter('6', 'used*tariff'), meter('6'))).toBe(false)
    expect(rateInForce(item(meter('6')), '2026-01')).toBeNull()
  })
})
