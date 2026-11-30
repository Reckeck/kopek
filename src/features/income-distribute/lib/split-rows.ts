import { decimalAdd, decimalCmp, parseDecimal } from '@/shared/lib/decimal'

/**
 * One row of the distribution editor (spec B10): a sum or a share of the income, and where it goes. An account row is
 * edited here; an envelope or a goal row (from a rule) is kept as it is. The remainder is not a row of the editor: it is
 * always the last part and stays on the income's account (S6).
 */
export interface SplitRow {
  kind: 'sum' | 'percent'
  value: string
  target: Exclude<DistTarget, 'none'>
}

/** At most 20 rows (spec B15, BQ12). */
export const MAX_SPLIT_ROWS = 20

export const emptyRow = (): SplitRow => ({ kind: 'sum', value: '', target: { store: { id: '' } } })

export const storeOf = (row: SplitRow) => ('store' in row.target ? row.target.store.id : null)

/** The rows the core books: each row as asked, then the one remainder last. */
export function distributionRows(rows: readonly SplitRow[]): DistributionRow[] {
  return [
    ...rows.map(
      (row): DistributionRow => ({
        kind:
          row.kind === 'sum'
            ? { sum: { amount: parseDecimal(row.value) ?? '0' } }
            : { percent: { pct: parseDecimal(row.value) ?? '0' } },
        target: row.target,
      }),
    ),
    { kind: 'remainder', target: 'none' },
  ]
}

/** «Изменить раскладку» starts from the stored parts, the remainder left out. */
export function rowsOfParts(parts: readonly DistributionPart[]): SplitRow[] {
  return parts.flatMap((part): SplitRow[] => {
    if (typeof part.kind === 'string' || part.target === 'none') return []
    if ('sum' in part.kind) return [{ kind: 'sum', value: part.kind.sum.amount, target: part.target }]
    return [{ kind: 'percent', value: part.kind.percent.pct, target: part.target }]
  })
}

/** A rule's rows as the editor's (a template's rule, a rule that asks), the remainder left out: the editor adds it. */
export const rowsOfRule = (rows: readonly DistributionRow[]): SplitRow[] =>
  rows.flatMap((row): SplitRow[] => {
    if (typeof row.kind === 'string' || row.target === 'none') return []
    if ('sum' in row.kind) return [{ kind: 'sum', value: row.kind.sum.amount, target: row.target }]
    return [{ kind: 'percent', value: row.kind.percent.pct, target: row.target }]
  })

/**
 * The rows as the preview cut them for `keep_on_card_min` (B11): a cut row is sent as the sum it was cut to, so the
 * booking matches what the preview showed.
 */
export function cutRows(rows: readonly SplitRow[], preview: DistributionPreview | undefined): SplitRow[] {
  if (!preview?.cut.length) return [...rows]
  return rows.map((row, index) =>
    preview.cut.some((cut) => cut.row_index === index)
      ? { ...row, kind: 'sum', value: preview.rows[index]?.amount ?? row.value }
      : row,
  )
}

/** «Остаток → счёт»: the last row becomes the sum it resolved to plus what is left. */
export function fillRest(rows: readonly SplitRow[], preview: DistributionPreview | undefined): SplitRow[] {
  const remainder = preview?.remainder ?? '0'
  if (!rows.length || decimalCmp(remainder, '0') !== 1) return [...rows]
  const index = rows.length - 1
  const last = rows[index]
  // A preview of other rows (a row just added, still empty) has no amount for this one: its own sum, else nothing.
  const matches = preview?.rows.length === rows.length + 1
  const resolved = matches
    ? (preview?.rows[index]?.amount ?? '0')
    : last.kind === 'sum'
      ? (parseDecimal(last.value) ?? '0')
      : '0'
  const value = decimalAdd(resolved, remainder) ?? resolved
  return [...rows.slice(0, -1), { ...last, kind: 'sum', value }]
}

export type RowProblem = 'store' | 'amount' | 'percent' | 'sameStore'

/** What keeps a row from saving: no account, the income's own account, no positive sum, a share not in (0, 100]. */
export function rowProblem(row: SplitRow, incomeStore: string): RowProblem | null {
  const store = storeOf(row)
  if (store !== null && !store) return 'store'
  if (store === incomeStore) return 'sameStore'
  const value = parseDecimal(row.value)
  if (value === null || decimalCmp(value, '0') !== 1) return row.kind === 'sum' ? 'amount' : 'percent'
  if (row.kind === 'percent' && decimalCmp(value, '100') === 1) return 'percent'
  return null
}
