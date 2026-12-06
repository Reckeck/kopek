/** The month's flow (`get_month_flow`) shaped for the page: the split of the income, the groups' captions, the rows. */

export const FLOW_KINDS: readonly FlowGroupKind[] = ['income', 'fixed', 'put_aside', 'flexible', 'other']

/** Keys the panel can show besides a row: all flexible spending, all mandatory payments. */
export const GROUP_KEYS: Partial<Record<FlowGroupKind, string>> = { flexible: 'flexible', fixed: 'fixed' }

export const groupOf = (flow: MonthFlow, kind: FlowGroupKind): FlowGroup | null =>
  flow.groups.find((group) => group.kind === kind) ?? null

/** Nothing came in, nothing went out and nothing is planned. */
export function flowEmpty(flow: MonthFlow): boolean {
  return flow.groups.every((group) => group.rows.length === 0 && Number(group.actual) === 0)
}

/** `actual` of `planned` as a bar's fill, 0…100. */
export function fillPct(actual: string | number, planned: string | number | null): number {
  const whole = Number(planned ?? 0)
  if (!(whole > 0)) return Number(actual) > 0 ? 100 : 0
  return Math.max(0, Math.min(100, (Number(actual) / whole) * 100))
}

/** Where today stands on a bar of the whole month, in %; `undefined` for a closed month. */
export function todayPct(flow: MonthFlow): number | undefined {
  if (!flow.running || flow.days_total <= 0) return undefined
  return Math.min(100, (flow.days_elapsed / flow.days_total) * 100)
}

export interface SplitPart {
  kind: Exclude<FlowGroupKind, 'income'>
  planned: number
  actual: number
  /** Width of the part in the bar, %. */
  share: number
  /** How much of the part is done, % of its own width. */
  fill: number
}

/**
 * The income cut into its uses (Q1): mandatory, put aside, flexible and — only when there is any — other. The bar's
 * whole is the sum of the parts' sizes, each the larger of plan and fact, so a part over its plan still fits.
 */
export function splitParts(flow: MonthFlow): SplitPart[] {
  const parts = (['fixed', 'put_aside', 'flexible', 'other'] as const)
    .map((kind) => {
      const group = groupOf(flow, kind)
      const planned = Math.max(0, Number(group?.planned ?? 0))
      const actual = Math.max(0, Number(group?.actual ?? 0))
      return { kind, planned, actual, size: Math.max(planned, actual) }
    })
    .filter((part) => part.size > 0 && (part.kind !== 'other' || part.actual > 0))
  const whole = parts.reduce((sum, part) => sum + part.size, 0)
  return parts.map(({ size, ...part }) => ({
    ...part,
    share: whole > 0 ? (size / whole) * 100 : 0,
    fill: size > 0 ? Math.min(100, (part.actual / size) * 100) : 0,
  }))
}

/** How many of a group's planned rows are still ahead and how many are late. */
export function groupAhead(group: FlowGroup): { ahead: number; overdue: number } {
  return {
    ahead: group.rows.filter((row) => row.status === 'ahead').length,
    overdue: group.rows.filter((row) => row.status === 'overdue').length,
  }
}

/** Spent to date less the usual spending to the same day (Q2b): positive — more than usual. `null` without a baseline. */
export function deviation(row: Pick<FlowRow, 'actual' | 'usual_to_date'>): number | null {
  return row.usual_to_date === null ? null : Number(row.actual) - Number(row.usual_to_date)
}

export type FlowSort = 'deviation' | 'amount'

/** The flexible rows: the biggest excess over the usual first, or simply the biggest; without a baseline by amount. */
export function sortedRows(rows: readonly FlowRow[], sort: FlowSort): FlowRow[] {
  const byAmount = (left: FlowRow, right: FlowRow) => Number(right.actual) - Number(left.actual)
  if (sort === 'amount' || rows.every((row) => row.usual_to_date === null)) return [...rows].sort(byAmount)
  return [...rows].sort((left, right) => (deviation(right) ?? 0) - (deviation(left) ?? 0) || byAmount(left, right))
}

/** The widest deviation of the rows: the scale of the diverging bars. */
export function deviationScale(rows: readonly FlowRow[]): number {
  return Math.max(0, ...rows.map((row) => Math.abs(deviation(row) ?? 0)))
}

/** A planned row whose money has not moved yet: drawn lighter, with its day. */
export const rowPending = (row: Pick<FlowRow, 'status'>): boolean => row.status === 'ahead' || row.status === 'overdue'

/** The amount a row shows: what moved, or what is planned while nothing has. */
export function rowAmount(row: Pick<FlowRow, 'status' | 'actual' | 'planned'>): string {
  return rowPending(row) ? (row.planned ?? row.actual) : row.actual
}

/** The automation behind a row key `automation:<id>:<date>`; `null` for any other row. */
export function automationOf(key: string): string | null {
  const [source, id] = key.split(':')
  return source === 'automation' && id ? id : null
}

/** The category behind `category:<key>`. */
export function categoryOf(key: string): string | null {
  return key.startsWith('category:') ? key.slice('category:'.length) : null
}

/** What `get_flow_row_days` can draw for a picked key: a category, or the whole flexible / mandatory group. */
export function daysKeyOf(key: string): string | null {
  return key === 'flexible' || key === 'fixed' || key.startsWith('category:') ? key : null
}

export interface FlowPick {
  key: string
  kind: FlowGroupKind
  group: FlowGroup
  /** `null` when the whole group is picked. */
  row: FlowRow | null
  txIds: string[]
}

/** The panel's key of the operations the reading moves (not a row). */
export const MOVED_KEY = 'moved'

/** What a key points at: a row, or a whole group (`flexible`, `fixed`); `null` once the month no longer has it. */
export function pickOf(flow: MonthFlow, key: string | null): FlowPick | null {
  if (key === null) return null
  for (const group of flow.groups) {
    if (GROUP_KEYS[group.kind] === key) {
      return { key, kind: group.kind, group, row: null, txIds: group.rows.flatMap((row) => row.tx_ids) }
    }
    const row = group.rows.find((entry) => entry.key === key)
    if (row) return { key, kind: group.kind, group, row, txIds: row.tx_ids }
  }
  return null
}

/** A whole group as a row («Все гибкие траты»): its sum under the group's key, nothing a single row has. */
export function wholeRow(group: FlowGroup, key: string): FlowRow {
  return {
    key,
    name: '',
    source: 'operation',
    planned: null,
    actual: group.actual,
    native: null,
    day: null,
    status: 'unplanned',
    occurrence: null,
    limit: null,
    months: [],
    usual: group.usual,
    usual_to_date: null,
    forecast: null,
    tx_ids: group.rows.flatMap((row) => row.tx_ids),
  }
}

/** The months the feed of a flow row may reach into: a period reading counts operations dated around the month. */
export function feedWindow(month: string): { from: string; to: string } {
  const [year, number] = month.split('-').map(Number)
  const day = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return { from: day(new Date(year, number - 3, 1)), to: day(new Date(year, number + 1, 0)) }
}
