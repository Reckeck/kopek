import { describe, expect, it } from 'vitest'

import { fixedAmountOf, meterIconOf, meterRowOf, splitItems } from './utility-rows'

const base = { currency: 'rub', property_id: 'flat', store_id: null, category: 'utilities' }
const meter: UtilityItem = {
  id: 'water',
  name: 'Холодная вода',
  active: true,
  kind: { metered: { unit: 'м³', tariff: '46', formula: null, zones: [] } },
  ...base,
}
const month = (period: string, reading: string, consumption: string, amount: string): UtilityMonth => ({
  period,
  reading,
  consumption,
  amount,
  reading_id: null,
  payments: [],
  readings: [],
  zones: [],
  out_of_order: [],
})
const trend = (anomaly: boolean): UtilityTrend => ({
  item_id: 'water',
  currency: 'rub',
  months: [month('2026-09', '120', '5', '230'), month('2026-10', '124', '4', '184')],
  average: '200',
  delta_pct: null,
  forecast: null,
  anomaly,
  monthly: '184',
})

describe('utility rows', () => {
  it('picks the icon by the unit', () => {
    expect(meterIconOf('м³')).toBe('water')
    expect(meterIconOf('кВт·ч')).toBe('power')
    expect(meterIconOf('Гкал')).toBe('other')
  })

  it('reads the bill month of a meter', () => {
    expect(meterRowOf(meter, trend(false), '2026-09')).toMatchObject({
      reading: '120',
      consumption: '5',
      amount: '230',
    })
  })

  it('falls back to the last month and marks only it unusual', () => {
    expect(meterRowOf(meter, trend(true), '2026-12')).toMatchObject({ reading: '124', anomaly: true })
    expect(meterRowOf(meter, trend(true), '2026-09').anomaly).toBe(false)
    expect(meterRowOf(meter, undefined, '2026-10')).toMatchObject({ reading: null, amount: null })
  })

  it('splits active meters from the rest', () => {
    const rent: UtilityItem = {
      ...meter,
      id: 'rent',
      kind: { housing: { amount: '35000', deposit: null, due_day: 10, automation_id: null } },
    }
    const off: UtilityItem = { ...meter, id: 'off', active: false }
    expect(splitItems([meter, rent, off])).toEqual({ meters: [meter], fixed: [rent] })
    expect(fixedAmountOf(rent)).toBe('35000')
  })
})
