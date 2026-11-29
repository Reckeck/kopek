/**
 * «Куда делись» (board 450765): the month's income split into what was spent, moved to own wallets, lent or lost, and
 * what stayed on the accounts — the where-it-went report read as the board's rows and bar.
 */

/** A row of «Куда делись 150 000 ₽»: the direction and its sum. */
export interface WhereLine {
  key: 'spending' | 'moved' | 'invested' | 'lent' | 'losses' | 'left'
  value: number
}

/** A segment of the bar under the figure: its colour key and its share of the whole, percent. */
export interface WhereSegment {
  key: 'spending' | 'moved' | 'other' | 'left'
  value: number
  share: number
}

export interface WhereView {
  income: number
  spending: number
  /** Moved to own wallets: «Себе». */
  moved: number
  lines: WhereLine[]
  segments: WhereSegment[]
  /** The moves between own wallets, biggest first. */
  movedItems: WhereItem[]
}

const rowValue = (report: WhereReport, kind: WhereKind) =>
  Number(report.rows.find((row) => row.kind === kind)?.value ?? 0)

/**
 * The board's figures from the report: spending first, then the moves, the investments (only when there were any), the
 * loans, the exchange losses and what is left; the bar takes spending, «себе», debts with losses, and the rest.
 */
export function whereView(report: WhereReport | null | undefined): WhereView | null {
  if (!report) return null
  const income = Number(report.income)
  const spending = rowValue(report, 'spending')
  const moved = rowValue(report, 'moved')
  const invested = rowValue(report, 'invested')
  const lent = rowValue(report, 'lent')
  const losses = rowValue(report, 'losses')
  const left = Number(report.left)
  const lines: WhereLine[] = [
    { key: 'spending', value: spending },
    { key: 'moved', value: moved },
    ...(invested ? [{ key: 'invested' as const, value: invested }] : []),
    { key: 'lent', value: lent },
    { key: 'losses', value: losses },
    { key: 'left', value: left },
  ]
  const parts = [
    { key: 'spending' as const, value: spending },
    { key: 'moved' as const, value: moved + invested },
    { key: 'other' as const, value: lent + losses },
    { key: 'left' as const, value: Math.max(0, left) },
  ]
  const whole = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0)
  const segments = parts
    .filter((part) => part.value > 0)
    .map((part) => ({ ...part, share: whole > 0 ? (part.value / whole) * 100 : 0 }))
  const movedItems = report.rows.find((row) => row.kind === 'moved')?.items ?? []
  return { income, spending, moved, lines, segments, movedItems }
}
