/**
 * What an operation's row says when the reading counts it apart from its own month (budget rework W3d): «из ноября»
 * for money that moved in another month, «за январь» for money of this month that is for another one, «часть за
 * декабрь» for the month's share of a spread.
 */
export type BasisMarkKind = 'from' | 'for' | 'part'

export interface BasisMark {
  kind: BasisMarkKind
  /** `YYYY-MM`: the month the mark names. */
  month: string
  /** The last month of a spread («за декабрь – февраль»); null for one month. */
  until: string | null
}

/** The mark of one moved operation in the shown month under the reading it was read by. */
export function basisMark(moved: MovedOperation, month: string, basis: 'period' | 'money_date'): BasisMark | null {
  if (moved.money_month !== month) return { kind: 'from', month: moved.money_month, until: null }
  const first = moved.months[0]
  const last = moved.months[moved.months.length - 1]
  if (!first || !last) return null
  if (first === last) return first === month ? null : { kind: 'for', month: first, until: null }
  if (basis === 'period' && moved.months.includes(month)) return { kind: 'part', month, until: null }
  return { kind: 'for', month: first, until: last }
}

/** Operation id → its mark, for the operations of the shown month the reading moves. */
export function basisMarks(
  moved: readonly MovedOperation[],
  month: string,
  basis: 'period' | 'money_date',
): Record<string, BasisMark> {
  const marks: Record<string, BasisMark> = {}
  for (const entry of moved) {
    const mark = basisMark(entry, month, basis)
    if (mark) marks[entry.tx_id] = mark
  }
  return marks
}
