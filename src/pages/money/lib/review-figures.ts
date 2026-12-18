/**
 * «Итоги»: the four figures (R2) and the month rows with one shared bar scale (R3), both from the cashflow report.
 * The months come from `flowReport` (first-data trim, mandatory/flexible cut, the running month as partial).
 */

import { type FlowMonth, flowReport } from './report-flow'

export interface ReviewFigures {
  income: number
  aside: number
  /** `aside / income` in whole percent; `null` without income. */
  asidePercent: number | null
  mandatory: number
  flexible: number
}

export interface ReviewMonthRow {
  /** `YYYY-MM`: the row label is formed by the view. */
  label: string
  income: number
  mandatory: number
  flexible: number
  spent: number
  net: number
  partial: boolean
  /** Shares of the shared scale, 0..1. */
  incomeBar: number
  mandatoryBar: number
  flexibleBar: number
}

export interface ReviewMonths {
  rows: ReviewMonthRow[]
  /** The longest bar of all rows: `max(income, spent)`; 0 without data. */
  scale: number
}

export function reviewFigures(report: CashflowReport | null | undefined): ReviewFigures | null {
  if (!report) return null
  const income = Number(report.total.income)
  const aside = Number(report.total.savings_moved)
  return {
    income,
    aside,
    asidePercent: income > 0 ? Math.round((aside / income) * 100) : null,
    mandatory: Number(report.total.fixed),
    flexible: Number(report.total.daily),
  }
}

const share = (value: number, scale: number) => (scale > 0 ? value / scale : 0)

function monthRow(month: FlowMonth, scale: number): ReviewMonthRow {
  return {
    label: month.month,
    income: month.income,
    mandatory: month.fixed,
    flexible: month.flexible,
    spent: month.spent,
    net: month.net,
    partial: month.partial,
    incomeBar: share(month.income, scale),
    mandatoryBar: share(month.fixed, scale),
    flexibleBar: share(month.flexible, scale),
  }
}

export function reviewMonths(report: CashflowReport | null | undefined): ReviewMonths | null {
  const view = flowReport(report)
  if (!view) return null
  const scale = Math.max(0, ...view.months.map((month) => Math.max(month.income, month.spent)))
  return { rows: view.months.map((month) => monthRow(month, scale)), scale }
}
