import { describe, expect, it } from 'vitest'

import { backdateInput, buildBackdateRows, readingsBefore } from './backdate-rows'

const meter = (zones: string[] = []): UtilityItem => ({
  id: 'power',
  name: 'Электричество',
  active: true,
  kind: { metered: { unit: 'kWh', tariff: '6', formula: null, zones } },
  currency: 'rub',
  property_id: 'flat',
  store_id: 'bank',
  category: 'utilities',
})

const month = (period: string, reading: string | null, paid = false): UtilityMonth => ({
  period,
  reading,
  consumption: null,
  amount: paid ? '600' : '0',
  reading_id: null,
  payments: paid ? [{} as Transaction] : [],
  readings: [],
  zones: [],
  out_of_order: [],
})

const trend = (months: UtilityMonth[]): UtilityTrend => ({
  item_id: 'power',
  currency: 'rub',
  months,
  average: null,
  delta_pct: null,
  forecast: null,
  anomaly: false,
  monthly: '0',
})

describe('buildBackdateRows', () => {
  it('lists the months from the start up to and including the bill on screen, filled with what is there', () => {
    const rows = buildBackdateRows(
      meter(),
      trend([month('2026-07', '1000'), month('2026-08', '1100', true)]),
      '2026-07',
      '2026-10',
    )
    expect(rows.map((row) => [row.period, row.readings[''], row.paid])).toEqual([
      ['2026-07', '1000', false],
      ['2026-08', '1100', true],
      ['2026-09', '', false],
      ['2026-10', '', false],
    ])
  })

  it('a fixed bill starts from the price in force in each month', () => {
    const fixed: UtilityItem = {
      ...meter(),
      kind: { static: { amount: '700' } },
      rates: [
        { from: '', tariff: null, formula: null, amount: '500' },
        { from: '2026-09', tariff: null, formula: null, amount: '700' },
      ],
    }
    expect(buildBackdateRows(fixed, null, '2026-08', '2026-10').map((row) => row.amount)).toEqual(['500', '700', '700'])
  })

  it('a multi-rate meter asks a reading per zone', () => {
    const [row] = buildBackdateRows(meter(['day', 'night']), null, '2026-09', '2026-10')
    expect(row.readings).toEqual({ day: '', night: '' })
  })
})

describe('readingsBefore', () => {
  it('is the last reading before the month', () => {
    expect(readingsBefore(meter(), trend([month('2026-06', '900'), month('2026-07', '1000')]), '2026-08')).toEqual({
      '': 1000,
    })
  })
})

describe('backdateInput', () => {
  it('sends the unpaid rows that carry a reading', () => {
    const rows = buildBackdateRows(meter(), trend([month('2026-08', '1100', true)]), '2026-07', '2026-10')
    rows[0].readings[''] = '1050'
    expect(backdateInput(meter(), rows, false, null).rows).toEqual([
      { period: '2026-07', reading: '1050', zone_readings: [], amount: null },
    ])
  })
})
