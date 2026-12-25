import { groupAhead, groupOf, rowAmount, sortedRows } from './flow-view'

/** Rows shown before «all categories» expands the rest. */
export const TOP_ROWS = 5

export interface OptionalRow {
  key: string
  name: string
  actual: number
  /** The limit, else the usual to the same day; `null` without either. */
  baseline: number | null
  /** `actual − baseline`; `null` without a baseline. */
  delta: number | null
  state: 'over' | 'under' | 'even' | null
  hasLimit: boolean
  /** No limit and the usual to this day is 0: nothing to compare with, the category is new this month. */
  firstTime: boolean
  txIds: string[]
}

export interface OptionalBlock {
  actual: number
  top: OptionalRow[]
  rest: OptionalRow[]
}

function optionalRow(row: FlowRow): OptionalRow {
  const firstTime = row.limit === null && row.usual_to_date !== null && !(Number(row.usual_to_date) > 0)
  const baselineRaw = firstTime ? null : (row.limit ?? row.usual_to_date)
  const baseline = baselineRaw === null ? null : Number(baselineRaw)
  const actual = Number(row.actual)
  const delta = baseline === null ? null : actual - baseline
  let state: OptionalRow['state'] = null
  if (delta !== null) state = delta > 0 ? 'over' : delta < 0 ? 'under' : 'even'
  return {
    key: row.key,
    name: row.name,
    actual,
    baseline,
    delta,
    state,
    hasLimit: row.limit !== null,
    firstTime,
    txIds: row.tx_ids,
  }
}

/** M3: the flexible categories, the biggest excess first, the first five and the rest. */
export function optionalBlock(flow: MonthFlow): OptionalBlock {
  const group = groupOf(flow, 'flexible')
  const rows = sortedRows(group?.rows ?? [], 'deviation').map(optionalRow)
  return { actual: Number(group?.actual ?? 0), top: rows.slice(0, TOP_ROWS), rest: rows.slice(TOP_ROWS) }
}

export interface MandatoryRow {
  key: string
  name: string
  day: number | null
  amount: number
  status: FlowStatus
  source: FlowSource
}

export interface MandatoryBlock {
  /** Open month: the larger of plan and fact; closed: the fact. */
  total: number
  paid: number
  /** Planned sums of the rows still ahead or late. */
  ahead: number
  aheadCount: number
  overdueCount: number
  /** Rows in day order, those without a day last. */
  rows: MandatoryRow[]
  /** Day → sum still due, for the rest of the month. */
  dueDays: Record<number, number>
}

const dayOrder = (day: number | null): number => day ?? Number.POSITIVE_INFINITY

/** M4: the mandatory payments of the month. `closed`: a month that is over. */
export function mandatoryBlock(flow: MonthFlow, closed: boolean): MandatoryBlock {
  const group = groupOf(flow, 'fixed')
  const rows = [...(group?.rows ?? [])].sort(
    (left, right) => dayOrder(left.day) - dayOrder(right.day) || left.name.localeCompare(right.name),
  )
  const paid = Number(group?.actual ?? 0)
  const pending = rows.filter((row) => row.status === 'ahead' || row.status === 'overdue')
  const firstDay = flow.running ? flow.days_elapsed : 1
  const dueDays: Record<number, number> = {}
  for (const row of pending) {
    if (row.day === null || row.day < firstDay) continue
    dueDays[row.day] = (dueDays[row.day] ?? 0) + Number(row.planned ?? 0)
  }
  const counts = group ? groupAhead(group) : { ahead: 0, overdue: 0 }
  return {
    total: closed ? paid : Math.max(Number(group?.planned ?? 0), paid),
    paid,
    ahead: pending.reduce((sum, row) => sum + Number(row.planned ?? 0), 0),
    aheadCount: counts.ahead,
    overdueCount: counts.overdue,
    rows: rows.map((row) => ({
      key: row.key,
      name: row.name,
      day: row.day,
      amount: Number(rowAmount(row)),
      status: row.status,
      source: row.source,
    })),
    dueDays,
  }
}

export interface TaxDueRow {
  kind: DeadlineKind
  date: string
  part: number | null
  /** `amount − paid`; shown apart, never added to the mandatory total. */
  due: number
}

/** M4a: the board's deadlines of the shown month (`YYYY-MM`) that are not fully paid. */
export function taxDueRows(deadlines: readonly TaxDeadline[], month: string): TaxDueRow[] {
  return deadlines
    .filter((deadline) => deadline.date.startsWith(month) && Number(deadline.paid) < Number(deadline.amount))
    .map((deadline) => ({
      kind: deadline.kind,
      date: deadline.date,
      part: deadline.part ?? null,
      due: Number(deadline.amount) - Number(deadline.paid),
    }))
}

export interface SavingsRow {
  key: string
  name: string
  source: 'goal' | 'pot'
  actual: number
  planned: number | null
}

export interface SavingsBlock {
  actual: number
  planned: number
  /** Saved of plan, 0…1 (over the plan stays 1); `null` when nothing is planned: no ring. */
  ring: number | null
  goals: SavingsRow[]
}

/** M5: the ring and the goal rows; `null` when there are neither goals nor a plan (the block is hidden). */
export function savingsBlock(flow: MonthFlow): SavingsBlock | null {
  const group = groupOf(flow, 'put_aside')
  const planned = Number(group?.planned ?? 0)
  const actual = Number(group?.actual ?? 0)
  const goals = (group?.rows ?? []).flatMap((row): SavingsRow[] =>
    row.source === 'goal' || row.source === 'pot'
      ? [
          {
            key: row.key,
            name: row.name,
            source: row.source,
            actual: Number(row.actual),
            planned: row.planned === null ? null : Number(row.planned),
          },
        ]
      : [],
  )
  if (goals.length === 0 && !(planned > 0)) return null
  return { actual, planned, ring: planned > 0 ? Math.min(1, actual / planned) : null, goals }
}
