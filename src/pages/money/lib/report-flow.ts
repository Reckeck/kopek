/**
 * «Отчёты → Поток» (budget rework W6, chart Q5): does a month make ends meet, and how does it compare with the others.
 * One entry per month from the first month with data: the income beside the spending cut into mandatory and flexible,
 * what was put aside and what stayed; the usual month (D11), the best and the worst, the running month as partial.
 */

export interface FlowMonth {
  /** `YYYY-MM`. */
  month: string
  income: number
  fixed: number
  flexible: number
  spent: number
  aside: number
  /** `income − spent`: what was not spent. */
  net: number
  /** The running month: its sums are not final. */
  partial: boolean
  /** The running month's spending at its end; `null` for a finished month or without a forecast. */
  forecast: number | null
}

export interface FlowReportView {
  /** Oldest first; the months before the first operation are left out. */
  months: FlowMonth[]
  /** The usual month (the median of the last six finished months); `null` with fewer than two. */
  usualSpent: number | null
  usualNet: number | null
  usualMonths: number
  best: FlowMonth | null
  worst: FlowMonth | null
  running: { month: string; elapsed: number; total: number } | null
  hasData: boolean
}

export function flowReport(report: CashflowReport | null | undefined): FlowReportView | null {
  if (!report) return null
  const shape = report.shape
  const running = shape.running
  const months = report.rows
    .filter((row) => !shape.first_data_month || row.month >= shape.first_data_month)
    .map((row): FlowMonth => {
      const fixed = Number(row.fixed)
      const flexible = Number(row.daily)
      const partial = running?.month === row.month
      return {
        month: row.month,
        income: Number(row.income),
        fixed,
        flexible,
        spent: fixed + flexible,
        aside: Number(row.savings_moved),
        net: Number(row.net),
        partial,
        forecast: partial && running?.forecast_spent != null ? Number(running.forecast_spent) : null,
      }
    })
  const of = (key: string | null) => months.find((row) => row.month === key) ?? null
  return {
    months,
    usualSpent: shape.usual_spent === null ? null : Number(shape.usual_spent),
    usualNet: shape.usual_net === null ? null : Number(shape.usual_net),
    usualMonths: shape.usual_months,
    best: of(shape.best_month),
    // One finished month is both: only the best is named then.
    worst: shape.worst_month === shape.best_month ? null : of(shape.worst_month),
    running: running ? { month: running.month, elapsed: running.days_elapsed, total: running.days_total } : null,
    hasData: months.some((row) => row.income || row.spent),
  }
}

/** The month a report opens on: the picked one while the report still has it, else the last. */
export function pickedMonth(view: FlowReportView | null, picked: string | null): FlowMonth | null {
  if (!view?.months.length) return null
  return view.months.find((row) => row.month === picked) ?? (view.months.at(-1) as FlowMonth)
}
