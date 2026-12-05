import { describe, expect, it } from 'vitest'

import { aboveUsualPct, meterFields, usedOf } from './meter-fields'

const base = { currency: 'rub', property_id: 'flat', store_id: null, category: 'utilities', active: true }
const line = (item: UtilityItem, zones: ZoneBillLine[] = []): UtilityBillLine => ({
  item,
  previous_reading: '120',
  reading: '124',
  consumption: '4',
  amount: '184',
  paid: '0',
  includes_deposit: false,
  credit: null,
  zones,
  estimate: null,
})
const water: UtilityItem = {
  id: 'water',
  name: 'Вода',
  kind: { metered: { unit: 'м³', tariff: '46', formula: null, zones: [] } },
  ...base,
}
const power: UtilityItem = {
  id: 'power',
  name: 'Свет',
  kind: { metered: { unit: 'кВт·ч', tariff: '6', formula: null, zones: ['день', 'ночь'] } },
  ...base,
}
const rent: UtilityItem = { id: 'rent', name: 'Аренда', kind: { static: { amount: '700' } }, ...base }

describe('meter fields', () => {
  it('gives a field per meter and per zone, the sum under the last one', () => {
    const fields = meterFields([
      line(water),
      line(power, [
        { zone: 'день', previous_reading: '10', reading: null },
        { zone: 'ночь', previous_reading: '5', reading: null },
      ]),
      line(rent),
    ])
    expect(fields.map((field) => [field.key, field.previous, field.stored, field.last])).toEqual([
      ['water|', '120', '124', true],
      ['power|день', '10', null, false],
      ['power|ночь', '5', null, true],
    ])
  })

  it('counts what a reading used', () => {
    expect(usedOf('120', '124')).toBe(4)
    expect(usedOf('120', '119')).toBeNull()
    expect(usedOf(null, '5')).toBe(5)
    expect(usedOf('120', '')).toBeNull()
  })

  it('says how far above the usual a sum is', () => {
    expect(aboveUsualPct(1102, '787')).toBe(40)
    expect(aboveUsualPct(900, '787')).toBeNull()
    expect(aboveUsualPct(900, null)).toBeNull()
  })
})
