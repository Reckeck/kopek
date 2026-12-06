/** Cash flow, year, category and net worth reports. */

import { flows, meta, money } from './flows'
import type { AnalyticsMockContext, MockFlow } from './flows'
import { mockNetWorth } from '../market'
import { ledgerWorth } from './worth-split'

export { categories } from './categories-report'

export function cashflow(ctx: AnalyticsMockContext, months: string[], filter: ReportFilter): CashflowReport {
  const all = flows(ctx, filter.basis ?? 'period')
  const byDate = flows(ctx, 'money_date')
  const rows = months.map((month): CashflowRow => {
    const of = (test: (flow: MockFlow) => boolean, source = all, field: 'value' | 'withheld' = 'value') =>
      source.filter((flow) => flow.month === month && test(flow)).reduce((sum, flow) => sum + flow[field], 0)
    const income = of((flow) => flow.incoming && flow.group === 'income')
    const withheld = of((flow) => flow.incoming && flow.group === 'income', all, 'withheld')
    const incomeByDate = of((flow) => flow.incoming && flow.group === 'income', byDate)
    const fixed = of((flow) => !flow.incoming && flow.group === 'fixed')
    const daily = of((flow) => !flow.incoming && flow.group !== 'fixed' && flow.group !== 'service')
    return {
      month,
      income: money(income),
      withheld: money(withheld),
      income_by_money_date: money(incomeByDate),
      fixed: money(fixed),
      daily: money(daily),
      savings_moved: '0',
      budget_in: '0',
      budget_out: '0',
      net: money(income - fixed - daily),
    }
  })
  const sum = (field: keyof CashflowRow) => money(rows.reduce((acc, row) => acc + Number(row[field]), 0))
  return {
    meta: meta(ctx, months, filter),
    rows,
    total: {
      month: '',
      income: sum('income'),
      withheld: sum('withheld'),
      income_by_money_date: sum('income_by_money_date'),
      fixed: sum('fixed'),
      daily: sum('daily'),
      savings_moved: '0',
      budget_in: '0',
      budget_out: '0',
      net: sum('net'),
    },
    shape: shapeOf(ctx, rows),
  }
}

const medianOf = (values: number[]): number | null => {
  if (!values.length) return null
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** The months as a whole, as `cashflow_shape`: first data month, the usual month, best and worst, the running month. */
function shapeOf(ctx: AnalyticsMockContext, rows: CashflowRow[]): CashflowShape {
  const today = new Date()
  const current = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  const firstData = flows(ctx, 'money_date').reduce<string | null>(
    (first, flow) => (first === null || flow.month < first ? flow.month : first),
    null,
  )
  const full = rows.filter((row) => firstData !== null && row.month >= firstData && row.month < current)
  const usual = full.length < 2 ? [] : full.slice(-6)
  const spent = (row: CashflowRow) => Number(row.fixed) + Number(row.daily)
  const byNet = [...full].sort((left, right) => Number(right.net) - Number(left.net))
  const running = rows.find((row) => row.month === current)
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const text = (value: number | null) => (value === null ? null : money(value))
  return {
    first_data_month: firstData,
    usual_months: usual.length,
    usual_spent: text(medianOf(usual.map(spent))),
    usual_net: text(medianOf(usual.map((row) => Number(row.net)))),
    best_month: full.length >= 2 ? (byNet[0]?.month ?? null) : null,
    worst_month: full.length >= 2 ? (byNet.at(-1)?.month ?? null) : null,
    running: running
      ? {
          month: running.month,
          days_elapsed: today.getDate(),
          days_total: days,
          // The pace of the days lived, never under what is already spent.
          forecast_spent: money(Math.max(spent(running), (spent(running) / today.getDate()) * days)),
        }
      : null,
    skipped_no_rate: flows(ctx, 'money_date').filter(
      (flow) => flow.unpriced !== null && rows.some((row) => row.month === flow.month),
    ).length,
  }
}

export function yearReport(ctx: AnalyticsMockContext, months: string[], filter: ReportFilter): YearReport {
  const cash = cashflow(ctx, months, filter)
  const toRow = (row: CashflowRow): YearRow => {
    const income = Number(row.income)
    const fact = income - Number(row.fixed) - Number(row.daily)
    const plan = income * 0.1
    return {
      month: row.month,
      income: row.income,
      fixed: row.fixed,
      daily: row.daily,
      savings_plan: money(plan),
      savings_fact: money(fact),
      deviation: money(fact - plan),
      saved_pct: income ? money((fact / income) * 100) : '0',
      empty: !income && !Number(row.fixed) && !Number(row.daily),
    }
  }
  const rows = cash.rows.map(toRow)
  const filled = rows.filter((row) => !row.empty)
  const byFact = [...filled].sort((left, right) => Number(right.savings_fact) - Number(left.savings_fact))
  const avg = (field: 'income' | 'fixed' | 'daily') =>
    money(filled.reduce((sum, row) => sum + Number(row[field]), 0) / Math.max(1, filled.length))
  return {
    meta: cash.meta,
    year: Number(months[0]?.slice(0, 4)),
    rows,
    total: toRow(cash.total),
    average: toRow({ ...cash.total, income: avg('income'), fixed: avg('fixed'), daily: avg('daily') }),
    best_month: byFact[0]?.month ?? null,
    worst_month: byFact[byFact.length - 1]?.month ?? null,
  }
}

export function networth(ctx: AnalyticsMockContext, months: string[], filter: ReportFilter): NetworthReport {
  // Like the core: every leg a store holds (fees too), split by the store's kind.
  const scope = filter.scope.store_ids
  const current = new Date().toISOString().slice(0, 7)
  const points = months.map((month): NetworthPoint => {
    const split = ledgerWorth(ctx, month, scope)
    const net = split.financial + split.non_financial - split.liabilities
    if (month === current && !scope.length) {
      // Like the core: the current point is today's valuation, the one the summary shows.
      const worth = mockNetWorth()
      return {
        month,
        financial: money(Number(worth.financial)),
        crypto: money(Math.min(split.crypto, Number(worth.financial))),
        non_financial: money(Number(worth.non_financial)),
        receivables: money(Number(worth.receivables)),
        liabilities: money(Number(worth.liabilities)),
        payables: money(Number(worth.payables)),
        net: money(Number(worth.net)),
      }
    }
    return {
      month,
      financial: money(split.financial),
      crypto: money(split.crypto),
      non_financial: money(split.non_financial),
      receivables: '0',
      liabilities: money(Math.max(0, split.liabilities)),
      payables: '0',
      net: money(net),
    }
  })
  return { meta: meta(ctx, months, filter), points, has_data: points.some((point) => Number(point.net) !== 0) }
}
