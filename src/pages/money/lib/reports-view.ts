import { formatMonthKey } from '@/shared/lib/format'

/** The tabs of «Отчёты»; the first is the default address. */
export const REPORT_KINDS = ['flow', 'year', 'categories', 'compare', 'inflation'] as const
export type ReportTab = (typeof REPORT_KINDS)[number]

/** The tab an address names; anything unknown is the first. */
export function reportTab(raw: unknown): ReportTab {
  const value = Array.isArray(raw) ? raw[0] : raw
  return REPORT_KINDS.find((kind) => kind === value) ?? REPORT_KINDS[0]
}

const percent = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null)

export interface FlowView {
  /** One entry per month, oldest first: income, spending and what stayed. */
  months: { month: string; income: number; spent: number; net: number }[]
  income: number
  spent: number
  net: number
  /** What stayed as a share of the income, percent; none without income. */
  rate: number | null
  hasData: boolean
}

/** The cash-flow report as the bars and the four tiles: spending is the fixed and the everyday spending together. */
export function flowView(report: CashflowReport | null | undefined): FlowView | null {
  if (!report) return null
  const months = report.rows.map((row) => {
    const income = Number(row.income)
    const spent = Number(row.fixed) + Number(row.daily)
    return { month: row.month, income, spent, net: income - spent }
  })
  const income = months.reduce((sum, row) => sum + row.income, 0)
  const spent = months.reduce((sum, row) => sum + row.spent, 0)
  return {
    months,
    income,
    spent,
    net: income - spent,
    rate: percent(income - spent, income),
    hasData: months.some((row) => row.income || row.spent),
  }
}

export interface YearView {
  year: number
  months: { month: string; income: number; spent: number; saved: number; savedPct: number | null; empty: boolean }[]
  saved: number
  savedPct: number | null
  best: string | null
  worst: string | null
  hasData: boolean
}

/** The year report as the month table and the totals; a month with no money at all keeps its row but reads empty. */
export function yearView(report: YearReport | null | undefined): YearView | null {
  if (!report) return null
  const months = report.rows.map((row) => ({
    month: row.month,
    income: Number(row.income),
    spent: Number(row.fixed) + Number(row.daily),
    saved: Number(row.savings_fact),
    savedPct: row.empty ? null : Number(row.saved_pct),
    empty: row.empty,
  }))
  return {
    year: report.year,
    months,
    saved: Number(report.total.savings_fact),
    savedPct: Number(report.total.income) > 0 ? Number(report.total.saved_pct) : null,
    best: report.best_month,
    worst: report.worst_month,
    hasData: months.some((row) => !row.empty),
  }
}

export interface SpendingShare {
  key: string
  value: number
  /** Percent of all spending. */
  share: number
}

/** The key of the «Остальное» slice; no category has it. */
export const REST_KEY = '__rest'

/**
 * The month's spending by top-level category, the biggest first; what is past the `limit`-th goes to one «rest» entry.
 * Spending is the fixed and everyday groups; income, savings and service money are not spending.
 */
export function spendingShares(report: CategoriesReport | null | undefined, limit = 6): SpendingShare[] {
  if (!report) return []
  const rows = report.groups
    .filter((block) => block.group === 'fixed' || block.group === 'daily')
    .flatMap((block) => block.rows)
    .filter((row) => !row.parent && Number(row.total) > 0)
    .map((row) => ({ key: row.key, value: Number(row.total) }))
    .sort((left, right) => right.value - left.value)
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  if (!total) return []
  const head = rows.slice(0, limit)
  const rest = rows.slice(limit).reduce((sum, row) => sum + row.value, 0)
  const all = rest ? [...head, { key: REST_KEY, value: rest }] : head
  return all.map((row) => ({ ...row, share: (row.value / total) * 100 }))
}

export interface CompareView {
  /** Cumulative spending by day of the month; a day that has not come yet is `null`. */
  current: (number | null)[]
  previous: number[]
  /** The last day lived, as an index; none for a past month (whole) or a month not begun. */
  todayIndex: number | null
  /** Today's total against the same day of the other month. */
  atToday: { current: number; previous: number; diff: number } | null
  hasData: boolean
}

function running(days: CalendarDay[]): number[] {
  let sum = 0
  return days.map((day) => (sum += Number(day.spent)))
}

/**
 * This month's spending piled up day by day against the month before. The shorter month's tail repeats its total, so
 * the two lines span the longer one; days ahead of `today` have no value in the running month.
 */
export function compareView(
  current: CalendarMonth | null | undefined,
  previous: CalendarMonth | null | undefined,
  today: string,
): CompareView | null {
  if (!current || !previous) return null
  const length = Math.max(current.days.length, previous.days.length)
  const lived = running(current.days)
  const before = running(previous.days)
  const lastLived = current.days.reduce((last, day, index) => (day.date <= today ? index : last), -1)
  const wholeMonth = lastLived === current.days.length - 1
  const pad = (values: number[]) =>
    Array.from({ length }, (_unused, index) => values[Math.min(index, values.length - 1)] ?? 0)
  const stop = wholeMonth ? length : lastLived + 1
  const currentLine = pad(lived).map((value, index) => (index < stop ? value : null))
  const previousLine = pad(before)
  const todayIndex = wholeMonth || lastLived < 0 ? null : lastLived
  const at = wholeMonth ? current.days.length - 1 : lastLived
  const atToday =
    at >= 0 ? { current: lived[at], previous: previousLine[at], diff: lived[at] - previousLine[at] } : null
  return {
    current: currentLine,
    previous: previousLine,
    todayIndex,
    atToday,
    hasData: (lived.at(-1) ?? 0) > 0 || (before.at(-1) ?? 0) > 0,
  }
}

export interface InflationView {
  months: string[]
  nominal: number[]
  real: number[]
  nominalChange: number | null
  realChange: number | null
  rate: number | null
  hasData: boolean
}

export function inflationView(report: InflationReport | null | undefined): InflationView | null {
  if (!report) return null
  const nominal = report.points.map((point) => Number(point.nominal_net))
  return {
    months: report.points.map((point) => point.month),
    nominal,
    real: report.points.map((point) => Number(point.real_net)),
    nominalChange: report.nominal_change_pct === null ? null : Number(report.nominal_change_pct),
    realChange: report.real_change_pct === null ? null : Number(report.real_change_pct),
    rate: report.meta.inflation_rate === null ? null : Number(report.meta.inflation_rate),
    hasData: nominal.some((value) => value !== 0),
  }
}

/** The month's short name for an axis: «янв», «Jan». */
export const monthShort = (month: string) => formatMonthKey(month, { month: 'short' })

/** The insight facts a sentence exists for here, as the keys of the sentences; the rest are for other reports. */
const SENTENCES: Partial<Record<InsightCode, { key: string; absKey?: string }>> = {
  saved: { key: 'insight.saved' },
  overspent: { key: 'insight.overspent' },
  no_income: { key: 'insight.no_income' },
  costliest_month: { key: 'insight.costliest_month' },
  best_month: { key: 'insight.best_month' },
  below_plan: { key: 'insight.below_plan' },
  top_category: { key: 'insight.top_category', absKey: 'insight.top_category_abs' },
  category_grew: { key: 'insight.category_grew' },
  spent_up: { key: 'insight.spent_up' },
  spent_down: { key: 'insight.spent_down' },
}

export interface InsightLine {
  key: string
  fact: Insight
}

/** The facts of a report that have a sentence, the sentence's key chosen by whether the fact carries a share. */
export function insightLines(insights: Insight[] | undefined): InsightLine[] {
  return (insights ?? []).flatMap((fact) => {
    const sentence = SENTENCES[fact.code]
    if (!sentence) return []
    return [{ key: fact.pct === null && sentence.absKey ? sentence.absKey : sentence.key, fact }]
  })
}

/** The days an axis names: the 1st, every week after it, and the last — dropped when it would crowd the last. */
export function dayTicks(length: number): number[] {
  const last = length - 1
  if (last < 0) return []
  const weeks = Array.from({ length: Math.floor(last / 7) + 1 }, (_unused, week) => week * 7).filter(
    (index) => last - index > 2 || index === 0,
  )
  return [...weeks, last].filter((index, position, all) => all.indexOf(index) === position)
}
