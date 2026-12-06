import { chartMonth } from '@/shared/lib/chart-theme'

/**
 * The reports of «Отчёты» (budget rework W6, decision D7): the flow of the months, the categories over time and — at
 * the advanced level only — inflation. The first is the default address.
 */
export const REPORT_KINDS = ['flow', 'categories', 'inflation'] as const
export type ReportTab = (typeof REPORT_KINDS)[number]

/** The reports a level offers: inflation is an advanced one. */
export const reportKinds = (advanced: boolean): ReportTab[] =>
  REPORT_KINDS.filter((kind) => advanced || kind !== 'inflation')

/** The report an address names; anything unknown, or not offered at this level, is the first. */
export function reportTab(raw: unknown, advanced = true): ReportTab {
  const value = Array.isArray(raw) ? raw[0] : raw
  return reportKinds(advanced).find((kind) => kind === value) ?? REPORT_KINDS[0]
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
export const monthShort = (month: string) => chartMonth(month)
