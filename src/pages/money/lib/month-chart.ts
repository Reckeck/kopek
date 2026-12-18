import { cumulativeNow } from './cumulative-chart'
import { groupOf } from './flow-view'

const toNumber = (value: string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value)

export interface MonthChartFigures {
  /** `free.spent`. */
  spent: number
  /** Flexible spending less its usual to the same day: positive — more than usual; `null` without a baseline. */
  vsUsual: number | null
  /** Running month: the pool less the forecast; any other: what is left. `null` when it is not known. */
  toEnd: number | null
}

export interface MonthChartModel {
  /** Days of the month, 1…`days_total`: every series below has one entry per day. */
  days: number[]
  /** Solid line up to today. */
  spent: (number | null)[]
  /** Dashed pace line: today's spent → `free.forecast` on the last day; empty for a month that is not running. */
  forecast: (number | null)[]
  /** The usual month's median, `null` entries without a baseline. */
  usual: (number | null)[]
  /** The usual band, `null` while the month has no such data. */
  band: { low: (number | null)[]; high: (number | null)[] } | null
  /** The level «available for flexible»; `null` without income. */
  pool: number | null
  /** The last lived day when the month is running. */
  today: number | null
  figures: MonthChartFigures
}

/** Straight pace line from today's spent to the forecast on the last day. */
function paceLine(total: number, today: number, spentToday: number, forecast: number): (number | null)[] {
  return Array.from({ length: total }, (_, index) => {
    const day = index + 1
    if (day < today) return null
    if (day === today) return spentToday
    return spentToday + ((forecast - spentToday) * (day - today)) / (total - today)
  })
}

/** M2: the series and the three figures of the month chart, from the month flow. */
export function monthChartModel(flow: MonthFlow): MonthChartModel {
  const days = flow.cumulative
  const total = Math.max(flow.days_total, days.length)
  const dayNumbers = Array.from({ length: total }, (_, index) => index + 1)
  const byDay = new Map(days.map((entry) => [entry.day, entry]))
  const column = (pick: (entry: CumDay) => string | null | undefined) =>
    dayNumbers.map((day) => {
      const entry = byDay.get(day)
      return entry ? toNumber(pick(entry)) : null
    })

  const spent = column((entry) => entry.spent)
  const usual = column((entry) => entry.usual)
  const low = column((entry) => entry.usual_low)
  const high = column((entry) => entry.usual_high)
  const hasBand = low.some((value) => value !== null) && high.some((value) => value !== null)

  const pool = toNumber(flow.free.pool)
  const forecast = toNumber(flow.free.forecast)
  const now = cumulativeNow(flow.cumulative)
  const today = flow.running ? (now?.day ?? Math.max(1, flow.days_elapsed)) : null
  const spentToday = now?.spent ?? 0
  const pace =
    today !== null && forecast !== null ? paceLine(total, today, spentToday, forecast) : dayNumbers.map(() => null)

  const flexible = groupOf(flow, 'flexible')
  const usualToDate = toNumber(flexible?.usual_to_date)
  const left = toNumber(flow.free.left)
  let toEnd: number | null
  if (flow.running) toEnd = pool !== null && forecast !== null ? pool - forecast : left
  else toEnd = left

  return {
    days: dayNumbers,
    spent,
    forecast: pace,
    usual,
    band: hasBand ? { low, high } : null,
    pool,
    today,
    figures: {
      spent: Number(flow.free.spent),
      vsUsual: flexible && usualToDate !== null ? Number(flexible.actual) - usualToDate : null,
      toEnd,
    },
  }
}
