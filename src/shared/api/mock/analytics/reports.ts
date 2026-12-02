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
