import { describe, expect, it } from 'vitest'

import { mockStores, newStore } from '../demo'
import { mock } from '../dispatch'

async function flat(tariff: string) {
  const home = newStore('Flat', 'property', '#000')
  const card = newStore('Card', 'bank', '#000')
  mockStores.push(home, card)
  const item = (await mock('create_utility_item', {
    input: {
      name: 'Water',
      active: true,
      kind: { metered: { unit: 'm3', tariff, formula: null, zones: [] } },
      currency: 'rub',
      property_id: home.id,
      store_id: null,
      category: 'utilities',
    },
  })) as UtilityItem
  return { home, card, item }
}

async function pay(setup: Awaited<ReturnType<typeof flat>>, period: string, amount: string, reading: string | null) {
  await mock('pay_utility_bill', {
    input: {
      property_id: setup.home.id,
      period,
      store_id: setup.card.id,
      timestamp: `${period}-20T12:00:00Z`,
      lines: [{ item_id: setup.item.id, amount, reading, reading_day: null, zone_readings: [], move_split: null }],
    },
  })
}

const meter = (setup: Awaited<ReturnType<typeof flat>>, period: string) =>
  mock('utility_month_meter', { itemId: setup.item.id, period }) as Promise<UtilityMonthMeter>

describe('readings from a paid sum on the mock', () => {
  it('derives the reading when a sum is paid, marked from the sum', async () => {
    const setup = await flat('15')
    await mock('add_meter_reading', { input: { item_id: setup.item.id, value: '1100', period: '2026-06', day: 1 } })
    await pay(setup, '2026-07', '200', null)
    const july = await meter(setup, '2026-07')
    expect(july.reading).toBe('1113.33')
    expect(july.source).toBe('from_sum')
    expect(july.mismatch).toBeNull()
  })

  it('shows what a typed month paid above its formula', async () => {
    const setup = await flat('6')
    await mock('add_meter_reading', { input: { item_id: setup.item.id, value: '1100', period: '2026-06', day: 1 } })
    await pay(setup, '2026-07', '650', '1200')
    const july = await meter(setup, '2026-07')
    expect(july.formula_amount).toBe('600.00')
    expect(july.mismatch).toEqual({ amount: '50.00', pct: '8.3' })
  })

  it('a formula of one month moves its reading and the chain after it', async () => {
    const setup = await flat('15')
    await mock('add_meter_reading', { input: { item_id: setup.item.id, value: '1100', period: '2026-06', day: 1 } })
    await pay(setup, '2026-07', '200', null)
    await pay(setup, '2026-08', '300', null)
    const set = (await mock('set_utility_month_formula', {
      itemId: setup.item.id,
      period: '2026-07',
      formula: 'used * tariff + 50',
    })) as UtilityMonthMeter
    expect(set.reading).toBe('1110')
    expect((await meter(setup, '2026-08')).reading).toBe('1130')
  })

  it('the backfill asks for a start, then writes the chain', async () => {
    const setup = await flat('15')
    await pay(setup, '2026-06', '150', null)
    await pay(setup, '2026-07', '300', null)
    const asked = (await mock('plan_utility_backfill', { itemId: setup.item.id, start: null })) as BackfillPlan
    expect(asked.needs_start).toBe(true)
    const start = { period: '2026-05', value: '1000' }
    const plan = (await mock('apply_utility_backfill', { itemId: setup.item.id, start })) as BackfillPlan
    expect(plan.rows.map((row) => row.reading)).toEqual(['1010', '1030'])
    expect((await meter(setup, '2026-07')).source).toBe('from_sum')
  })
})
