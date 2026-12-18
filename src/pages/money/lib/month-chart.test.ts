import { describe, expect, it } from 'vitest'

import { monthChartModel } from './month-chart'

const flexible = (actual: string, usualToDate: string | null): FlowGroup => ({
  kind: 'flexible',
  planned: '0',
  actual,
  usual: null,
  usual_to_date: usualToDate,
  rows: [],
})

const flow = (patch: Partial<MonthFlow> = {}): MonthFlow =>
  ({
    currency: 'RUB',
    month: '2026-12',
    running: true,
    days_elapsed: 4,
    days_total: 10,
    first_data_month: '2026-06',
    usual_months: 5,
    free: { pool: '1000', spent: '400', left: '600', per_day: '100', pace_delta: null, forecast: '1000' },
    groups: [flexible('400', '300')],
    cumulative: [
      { day: 1, spent: '100', usual: '50', usual_low: '30', usual_high: '70' },
      { day: 2, spent: '200', usual: '100', usual_low: '60', usual_high: '140' },
      { day: 3, spent: '300', usual: '150', usual_low: '90', usual_high: '210' },
      { day: 4, spent: '400', usual: '200', usual_low: '120', usual_high: '280' },
      ...Array.from({ length: 6 }, (_, index) => ({
        day: index + 5,
        spent: null,
        usual: String(250 + index * 50),
        usual_low: null,
        usual_high: null,
      })),
    ],
    spent_native: [],
    skipped_no_rate: 0,
    moved: [],
    ...patch,
  }) as unknown as MonthFlow

describe('monthChartModel', () => {
  it('ends the spent line at today', () => {
    const model = monthChartModel(flow())
    expect(model.days).toHaveLength(10)
    expect(model.spent.slice(0, 5)).toEqual([100, 200, 300, 400, null])
    expect(model.today).toBe(4)
  })

  it('draws the forecast straight from today spent to free.forecast on the last day', () => {
    const model = monthChartModel(flow())
    expect(model.forecast.slice(0, 3)).toEqual([null, null, null])
    expect(model.forecast[3]).toBe(400)
    expect(model.forecast[4]).toBe(500)
    expect(model.forecast[9]).toBe(1000)
  })

  it('has no forecast for a closed month or without a forecast', () => {
    expect(monthChartModel(flow({ running: false })).forecast.every((value) => value === null)).toBe(true)
    const noForecast = flow()
    noForecast.free.forecast = null
    expect(monthChartModel(noForecast).forecast.every((value) => value === null)).toBe(true)
  })

  it('reads the usual median and the band', () => {
    const model = monthChartModel(flow())
    expect(model.usual[0]).toBe(50)
    expect(model.band?.low.slice(0, 2)).toEqual([30, 60])
    expect(model.band?.high[3]).toBe(280)
  })

  it('has no usual and no band without a baseline', () => {
    const bare = flow({ usual_months: 0 })
    bare.cumulative = bare.cumulative.map((entry) => ({
      day: entry.day,
      spent: entry.spent,
      usual: null,
      usual_low: null,
      usual_high: null,
    }))
    const model = monthChartModel(bare)
    expect(model.usual.every((value) => value === null)).toBe(true)
    expect(model.band).toBeNull()
  })

  it('has no pool line without income', () => {
    const none = flow()
    none.free.pool = null
    expect(monthChartModel(none).pool).toBeNull()
    expect(monthChartModel(flow()).pool).toBe(1000)
  })

  it('computes the three figures', () => {
    const running = flow()
    running.free.forecast = '700'
    expect(monthChartModel(running).figures).toEqual({ spent: 400, vsUsual: 100, toEnd: 300 })
  })

  it('uses free.left to month end when not running and hides vs usual without a baseline', () => {
    const closed = flow({ running: false, groups: [flexible('400', null)] })
    expect(monthChartModel(closed).figures).toEqual({ spent: 400, vsUsual: null, toEnd: 600 })
  })
})
