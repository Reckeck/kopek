/** What the other reading («По периоду» / «По дате денег») would show for the same month (budget rework W3c). */
export interface BasisDiff {
  /** Both readings give every figure the same. */
  same: boolean
  /** Shown income − the other reading's. */
  income: number
  /** Shown spending (mandatory, flexible, other) − the other reading's. */
  spent: number
  /** Operations the readings count differently in this month: in it by one only, or spread over several months. */
  moved: MovedOperation[]
  /** Row key → the other reading's sum, for the shown rows whose sum differs. */
  rows: Record<string, number>
}

const SPENDING: readonly FlowGroupKind[] = ['fixed', 'flexible', 'other']
const cents = (value: number) => Math.round(value * 100) / 100

function actualOf(flow: MonthFlow, kinds: readonly FlowGroupKind[]): number {
  return flow.groups.filter((group) => kinds.includes(group.kind)).reduce((sum, group) => sum + Number(group.actual), 0)
}

function rowsOf(flow: MonthFlow): Map<string, FlowRow> {
  return new Map(flow.groups.flatMap((group) => group.rows.map((row) => [row.key, row] as const)))
}

/** The shown month under the chosen reading against the same month under the other one. */
export function basisDiff(shown: MonthFlow, other: MonthFlow): BasisDiff {
  const theirs = rowsOf(other)
  const rows: Record<string, number> = {}
  for (const [key, row] of rowsOf(shown)) {
    const was = Number(theirs.get(key)?.actual ?? 0)
    if (Math.abs(Number(row.actual) - was) >= 0.005) rows[key] = was
  }
  const moved = shown.moved
  const income = cents(actualOf(shown, ['income']) - actualOf(other, ['income']))
  const spent = cents(actualOf(shown, SPENDING) - actualOf(other, SPENDING))
  return {
    same: income === 0 && spent === 0 && moved.length === 0 && Object.keys(rows).length === 0,
    income,
    spent,
    moved,
    rows,
  }
}
