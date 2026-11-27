/**
 * The numbered notes on the capital line (boards 441287, 441799: «① май: просадка крипты −30 000 ₽ ② сентябрь:
 * переоценка квартиры»): the month crypto fell the most and the month property moved the most (a revaluation or a
 * purchase), each when it moved the capital by at least a hundredth. In month order, at most one of each.
 */
export type CapitalMarkKind = 'cryptoDrop' | 'property'

export interface CapitalMark {
  kind: CapitalMarkKind
  /** `YYYY-MM`. */
  month: string
  /** The move of that part of the capital over the month, signed. */
  delta: number
}

/** The share of the capital a move has to reach to earn a note. */
const NOTABLE = 0.01

export function capitalMarks(points: readonly NetworthPoint[], months: readonly string[]): CapitalMark[] {
  const sorted = [...points].sort((left, right) => left.month.localeCompare(right.month))
  const shown = new Set(months)
  let drop: CapitalMark | null = null
  let moved: CapitalMark | null = null
  for (let index = 1; index < sorted.length; index += 1) {
    const point = sorted[index]
    const month = point.month.slice(0, 7)
    if (!shown.has(month)) continue
    const before = sorted[index - 1]
    const floor = Math.abs(Number(point.net)) * NOTABLE
    const crypto = Number(point.crypto) - Number(before.crypto)
    const property = Number(point.non_financial) - Number(before.non_financial)
    if (crypto < 0 && -crypto >= floor && (!drop || crypto < drop.delta))
      drop = { kind: 'cryptoDrop', month, delta: crypto }
    if (property !== 0 && Math.abs(property) >= floor && (!moved || Math.abs(property) > Math.abs(moved.delta))) {
      moved = { kind: 'property', month, delta: property }
    }
  }
  return [drop, moved]
    .filter((mark): mark is CapitalMark => mark !== null)
    .sort((left, right) => left.month.localeCompare(right.month))
}
