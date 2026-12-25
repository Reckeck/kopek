import type { OptionalBlock, OptionalRow } from './month-blocks'

export interface OptionalBarGeometry {
  /** The bar's length, % of the biggest row of the block. */
  fill: number
  /** The baseline's place on the same scale, % (`null` without a baseline). */
  marker: number | null
  /** Whether the sum is past the baseline: the part beyond the marker is drawn as an excess. */
  over: boolean
}

const pct = (part: number, whole: number): number => (whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0)

/** The biggest sum among the shown rows and the rest: the common scale of the block's bars. */
export function optionalScale(block: Pick<OptionalBlock, 'top' | 'rest'>): number {
  return Math.max(0, ...[...block.top, ...block.rest].map((row) => row.actual))
}

/** A row's bar on the block's scale: its sum, and the limit or usual as a tick on the same line. */
export function optionalBar(row: Pick<OptionalRow, 'actual' | 'baseline'>, scale: number): OptionalBarGeometry {
  const marker = row.baseline === null ? null : pct(row.baseline, scale)
  return { fill: pct(row.actual, scale), marker, over: row.baseline !== null && row.actual > row.baseline }
}
