import { chartMonth } from '@/shared/lib/chart-theme'

/**
 * The reports of «Отчёты» (budget rework W6, decision D7): the flow of the months, the categories over time and
 * inflation. The first is the default address.
 */
export const REPORT_KINDS = ['flow', 'categories', 'inflation'] as const
export type ReportTab = (typeof REPORT_KINDS)[number]

/**
 * Whether «Инфляция» has something to show (purchase-items W3.8): the capital part at the advanced level, «Моя
 * инфляция» once the directory has a product. `null`: the level or the directory is still on its way.
 */
export function inflationOffered(advanced: boolean | null, products: number | null): boolean | null {
  if (advanced || (products ?? 0) > 0) return true
  return advanced === null || products === null ? null : false
}

/** The report an address names; an unknown one is the first, and so is inflation once it is known to have nothing. */
export function reportTab(raw: unknown, inflation: boolean | null = true): ReportTab {
  const value = Array.isArray(raw) ? raw[0] : raw
  const named = REPORT_KINDS.find((kind) => kind === value) ?? REPORT_KINDS[0]
  return named === 'inflation' && inflation === false ? REPORT_KINDS[0] : named
}

/** The reports offered: inflation when it has something to show, and while that is unknown only if it is the open one. */
export const reportKinds = (inflation: boolean | null, open: ReportTab = REPORT_KINDS[0]): ReportTab[] =>
  REPORT_KINDS.filter((kind) => kind !== 'inflation' || inflation || open === 'inflation')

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

/** The ticks of a months' axis: every third month back from the last, every month of a short line. */
export function monthTicks(months: string[]): { index: number; text: string }[] {
  const every = months.length > 5 ? 3 : 1
  return months.flatMap((month, index) =>
    (months.length - 1 - index) % every === 0 ? [{ index, text: monthShort(month) }] : [],
  )
}

/** The month's short name for an axis: «янв», «Jan». */
export const monthShort = (month: string) => chartMonth(month)
