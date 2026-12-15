import { pluralForm } from '@/shared/lib/format'

/** Rows of «Подорожали» and «Подешевели» at most. */
export const MOVERS = 5

/** The currency shown: the picked one while it is still in the answer, else the one with the most purchases. */
export function shownCurrency(
  report: PersonalInflation | null,
  picked: string | null,
): PersonalInflationCurrency | null {
  const all = report?.currencies ?? []
  return all.find((entry) => entry.currency === picked) ?? all[0] ?? null
}

/** The index as the change since its first month, percent: the line starts at zero, where the axis does. */
export const changeLine = (points: PersonalInflationPoint[]): number[] =>
  points.map((point) => Number(point.index) - 100)

/** What rose and what fell, each by its own percent, the furthest first; an unmoved price is in neither. */
export function movers(products: PersonalInflationProduct[]) {
  const ordered = [...products].sort((left, right) => Number(right.change_pct) - Number(left.change_pct))
  return {
    risen: ordered.filter((row) => Number(row.change_pct) > 0).slice(0, MOVERS),
    fallen: ordered
      .filter((row) => Number(row.change_pct) < 0)
      .reverse()
      .slice(0, MOVERS),
  }
}

/** The months of a row when they are not the figure's: its percent is over a shorter span. */
export function ownMonths(
  row: Pick<PersonalInflationProduct, 'first_month' | 'last_month'>,
  figure: Pick<PersonalInflationFigure, 'first_month' | 'last_month'>,
): { from: string; to: string } | null {
  const same = row.first_month === figure.first_month && row.last_month === figure.last_month
  return same ? null : { from: row.first_month, to: row.last_month }
}

/** A reason, with `suspect` in two: only some purchases of a product cost an odd price, or its price as a whole jumped. */
export type LeftOutKind = PersonalInflationReason | 'suspect_lines'

/** What the user can fix first, what only time brings last. */
const KINDS: LeftOutKind[] = ['no_quantity', 'suspect_lines', 'suspect', 'one_month', 'outside_run']

const kindOf = (row: PersonalInflationLeftOut): LeftOutKind =>
  row.reason === 'suspect' && row.counted ? 'suspect_lines' : row.reason

export interface LeftOutGroup {
  kind: LeftOutKind
  rows: PersonalInflationLeftOut[]
}

/** The products left out, by the reason. */
export const leftOutGroups = (rows: PersonalInflationLeftOut[]): LeftOutGroup[] =>
  KINDS.map((kind) => ({ kind, rows: rows.filter((row) => kindOf(row) === kind) })).filter(
    (group) => group.rows.length > 0,
  )

/** The key of a message that agrees with a count: `key.one`, `key.few`… */
export const countKey = (key: string, count: number, locale: string) => `${key}.${pluralForm(count, locale)}`

/** The span's months; the years are named only when they differ («с декабря 2025 по декабрь 2026»). */
export const crossesYears = (from: string, to: string) => from.slice(0, 4) !== to.slice(0, 4)
