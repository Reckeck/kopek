/**
 * The month as one flow (`get_month_flow`, `get_flow_row_days`) over the mock ledger, shaped like `month_flow.rs`:
 * booked operations by group, what the calendar still expects as planned rows, the usual level as the median of
 * the full months with data. Rough, as the rest of the mock: no automation matching, no native amounts.
 */

import type { MockBasis } from '../period'
import { monthKeyOf } from './budget-overview'
import { mockCalendar } from './entry'
import { flows, money } from './flows'
import type { AnalyticsMockContext, MockFlow } from './flows'

const USUAL_MONTHS = 6
const MIN_USUAL_MONTHS = 2
const SAVINGS_RATE = 0.1

type Pick = (flow: MockFlow) => boolean

const kindOf = (flow: MockFlow): FlowGroupKind | null => {
  if (flow.incoming) return flow.group === 'income' ? 'income' : null
  if (flow.group === 'fixed') return 'fixed'
  if (flow.group === 'savings') return 'put_aside'
  return flow.group === 'income' ? null : 'flexible'
}

const total = (list: MockFlow[]) => list.reduce((sum, flow) => sum + flow.value, 0)

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

interface Scope {
  month: string
  all: MockFlow[]
  shown: MockFlow[]
  history: string[]
  baseline: string[]
  firstData: string | null
  running: boolean
  elapsed: number
  days: number
}

function scopeOf(month: string, basis: MockBasis, ctx: AnalyticsMockContext): Scope {
  const [year, monthNumber] = month.split('-').map(Number)
  const all = flows(ctx, basis)
  const now = new Date()
  const current = monthKeyOf(now.getFullYear(), now.getMonth())
  const firstData = all.reduce<string | null>(
    (first, flow) => (first === null || flow.date.slice(0, 7) < first ? flow.date.slice(0, 7) : first),
    null,
  )
  const history = Array.from({ length: USUAL_MONTHS }, (_unused, slot) =>
    monthKeyOf(year, monthNumber - 1 - (USUAL_MONTHS - slot)),
  ).filter((key) => firstData !== null && key >= firstData && key < current)
  const days = new Date(year, monthNumber, 0).getDate()
  const running = current === month
  return {
    month,
    all,
    shown: all.filter((flow) => flow.month === month),
    history,
    baseline: history.length < MIN_USUAL_MONTHS ? [] : history,
    firstData,
    running,
    elapsed: running ? now.getDate() : month < current ? days : 0,
    days,
  }
}

const dayOf = (flow: MockFlow) => (flow.date.slice(0, 7) === flow.month ? Number(flow.date.slice(8, 10)) : 1)

const monthsOf = (scope: Scope, pick: Pick, upto?: number) =>
  scope.history.map((key) =>
    total(scope.all.filter((flow) => flow.month === key && pick(flow) && (upto === undefined || dayOf(flow) <= upto))),
  )

function usualOf(scope: Scope, pick: Pick) {
  if (scope.baseline.length === 0) return { usual: null, usual_to_date: null }
  const whole = median(monthsOf(scope, pick))
  const toDate = scope.elapsed > 0 ? median(monthsOf(scope, pick, scope.elapsed)) : null
  return { usual: whole === null ? null : money(whole), usual_to_date: toDate === null ? null : money(toDate) }
}

function cumulative(scope: Scope, pick: Pick): CumDay[] {
  const through = (key: string, day: number) =>
    total(scope.all.filter((flow) => flow.month === key && pick(flow) && Math.min(dayOf(flow), scope.days) <= day))
  return Array.from({ length: scope.days }, (_unused, index) => {
    const day = index + 1
    const months = scope.baseline.map((key) => through(key, day))
    const usual = median(months)
    return {
      day,
      spent: day <= scope.elapsed ? money(through(scope.month, day)) : null,
      usual: usual === null ? null : money(usual),
      usual_low: usual === null ? null : money(Math.min(...months)),
      usual_high: usual === null ? null : money(Math.max(...months)),
    }
  })
}

const blank = (key: string, name: string, source: FlowSource): FlowRow => ({
  key,
  name,
  source,
  planned: null,
  actual: '0',
  native: null,
  day: null,
  status: 'unplanned',
  occurrence: null,
  limit: null,
  months: [],
  usual: null,
  usual_to_date: null,
  forecast: null,
  tx_ids: [],
})

function categoryRows(
  scope: Scope,
  kind: FlowGroupKind,
  ctx: AnalyticsMockContext,
  limits: ReadonlyMap<string, number>,
): FlowRow[] {
  const keys = new Set(scope.shown.filter((flow) => kindOf(flow) === kind).map((flow) => flow.roots[0] ?? ''))
  if (kind === 'flexible') for (const key of limits.keys()) keys.add(key)
  const linear = (spent: number) =>
    scope.elapsed > 0 && scope.elapsed < scope.days ? (spent / scope.elapsed) * scope.days : spent
  return [...keys]
    .map((key) => {
      const pick: Pick = (flow) => kindOf(flow) === kind && (flow.roots[0] ?? '') === key
      const own = scope.shown.filter(pick)
      const actual = total(own)
      return {
        ...blank(`category:${key}`, ctx.categories.find((entry) => entry.key === key)?.name ?? key, 'category'),
        actual: money(actual),
        limit: kind === 'flexible' && limits.has(key) ? money(limits.get(key) ?? 0) : null,
        months: monthsOf(scope, pick).map(money),
        ...usualOf(scope, pick),
        forecast: kind === 'flexible' && scope.running ? money(linear(actual)) : null,
        tx_ids: own.map((flow) => flow.txId),
      }
    })
    .sort((left, right) => Number(right.actual) - Number(left.actual) || left.key.localeCompare(right.key))
}

/** What the calendar still expects this month, as planned rows in the flows' currency: money in is income, money out is mandatory. */
function plannedRows(month: string, ctx: AnalyticsMockContext, incoming: boolean): FlowRow[] {
  return mockCalendar(month, ctx)
    .upcoming.filter((item) => item.amount !== null && Number(item.amount) > 0 === incoming)
    .map((item) => ({
      ...blank(
        `automation:${item.source_id}:${item.date}`,
        item.title,
        item.kind === 'housing' ? 'utility' : item.kind === 'loan_payment' ? 'loan' : 'automation',
      ),
      planned: money(
        Math.abs(Number(item.amount)) * (item.asset ? ctx.priceOf(item.asset.symbol) : 1) * (ctx.scale ?? 1),
      ),
      day: Number(item.date.slice(8, 10)),
      status: 'ahead' as FlowStatus,
      occurrence: item.kind === 'automation' ? { date: item.date, planned_date: null } : null,
    }))
}

/** The operations the two readings count differently in the month, like `moved_operations` of `month_flow.rs`. */
function movedOperations(scope: Scope, basis: MockBasis, ctx: AnalyticsMockContext): MovedOperation[] {
  const byPeriod = basis === 'period' ? scope.all : flows(ctx, 'period')
  const theirs = flows(ctx, basis === 'period' ? 'money_date' : 'period')
  const sums = new Map<string, { date: string; here: number; other: number }>()
  const entry = (flow: MockFlow) => {
    const known = sums.get(flow.txId) ?? { date: flow.date, here: 0, other: 0 }
    sums.set(flow.txId, known)
    return known
  }
  for (const flow of scope.shown) entry(flow).here += flow.value
  for (const flow of theirs) if (flow.month === scope.month) entry(flow).other += flow.value
  return [...sums]
    .filter(([, sum]) => Math.abs(sum.here - sum.other) >= 0.005)
    .sort(([leftId, left], [rightId, right]) => left.date.localeCompare(right.date) || leftId.localeCompare(rightId))
    .map(([id, sum]) => ({
      tx_id: id,
      money_month: sum.date.slice(0, 7),
      months: [...new Set(byPeriod.filter((flow) => flow.txId === id).map((flow) => flow.month))].sort(),
      here: money(sum.here),
      other: money(sum.other),
    }))
}

const sumOf = (rows: FlowRow[], field: 'planned' | 'actual') =>
  rows.reduce((sum, row) => sum + Number(row[field] ?? 0), 0)

/** `limits`: the month limit of a category in the flows' currency, by category key. */
export function mockMonthFlow(
  month: string,
  basis: MockBasis,
  ctx: AnalyticsMockContext,
  limits: ReadonlyMap<string, number> = new Map(),
  /** The running month's put-aside under the stored plan (the number `list_savings` and the plan dialog show) and its split by the rule. */
  plan: { putAside: number; pots: (pool: number) => { key: string; name: string; amount: number }[] } | null = null,
): MonthFlow {
  const scope = scopeOf(month, basis, ctx)
  const of = (kind: FlowGroupKind) => scope.shown.filter((flow) => kindOf(flow) === kind)
  const incomeRows: FlowRow[] = [
    ...of('income').map((flow) => ({
      ...blank(
        `operation:${flow.txId}`,
        ctx.categories.find((entry) => entry.key === flow.key)?.name ?? flow.key,
        'operation',
      ),
      actual: money(flow.value),
      day: dayOf(flow),
      tx_ids: [flow.txId],
    })),
    ...plannedRows(month, ctx, true),
  ].sort((left, right) => (left.day ?? 0) - (right.day ?? 0))
  const fixedRows = [...plannedRows(month, ctx, false), ...categoryRows(scope, 'fixed', ctx, limits)]
  const flexibleRows = categoryRows(scope, 'flexible', ctx, limits)

  const actual = (kind: FlowGroupKind) => total(of(kind))
  const income = actual('income') + sumOf(incomeRows, 'planned')
  const fixed = actual('fixed') + sumOf(fixedRows, 'planned')
  const aside = scope.running && plan ? plan.putAside : income * SAVINGS_RATE
  const pool = income > 0 ? income - fixed - aside : null
  const spent = actual('flexible')
  const ahead = scope.days - scope.elapsed
  const group = (kind: FlowGroupKind, planned: number, rows: FlowRow[]): FlowGroup => ({
    kind,
    planned: money(planned),
    actual: money(actual(kind)),
    ...usualOf(scope, (flow) => kindOf(flow) === kind),
    rows,
  })
  return {
    currency: ctx.currency,
    month,
    running: scope.running,
    days_elapsed: scope.elapsed,
    days_total: scope.days,
    first_data_month: scope.firstData,
    usual_months: scope.baseline.length,
    free: {
      pool: pool === null ? null : money(pool),
      spent: money(spent),
      left: pool === null ? null : money(pool - spent),
      per_day: pool !== null && scope.running && ahead > 0 ? money((pool - spent) / ahead) : null,
      pace_delta: pool !== null && scope.running ? money((pool * scope.elapsed) / scope.days - spent) : null,
      forecast: scope.running ? money(flexibleRows.reduce((sum, row) => sum + Number(row.forecast ?? 0), 0)) : null,
    },
    groups: [
      group('income', income, incomeRows),
      group('fixed', fixed, fixedRows),
      group('put_aside', aside, [
        // The stored rule's part per pot (W5c); a finished month keeps its rows.
        ...(scope.running && plan ? plan.pots(aside) : []).map(
          (pot): FlowRow => ({
            ...blank(`pot:${pot.key}`, pot.name, 'pot'),
            planned: money(pot.amount),
            status: 'ahead',
          }),
        ),
        ...categoryRows(scope, 'put_aside', ctx, limits),
      ]),
      group('flexible', income - fixed - aside, flexibleRows),
      { kind: 'other', planned: '0', actual: '0', usual: null, usual_to_date: null, rows: [] },
    ],
    cumulative: cumulative(scope, (flow) => kindOf(flow) === 'flexible'),
    spent_native: [{ currency: ctx.currency.toUpperCase(), amount: money(spent + actual('fixed')) }],
    skipped_no_rate: scope.shown.filter((flow) => flow.unpriced !== null).length,
    moved: movedOperations(scope, basis, ctx),
  }
}

/** One part of the flow by day: a row's `category:<key>`, or the group `flexible` / `fixed`. */
export function mockFlowRowDays(month: string, key: string, basis: MockBasis, ctx: AnalyticsMockContext): CumDay[] {
  const scope = scopeOf(month, basis, ctx)
  if (key === 'flexible' || key === 'fixed') return cumulative(scope, (flow) => kindOf(flow) === key)
  if (!key.startsWith('category:')) throw new Error(`INVALID_INPUT: flow row ${key}`)
  const category = key.slice('category:'.length)
  return cumulative(
    scope,
    (flow) => (kindOf(flow) === 'flexible' || kindOf(flow) === 'fixed') && (flow.roots[0] ?? '') === category,
  )
}
