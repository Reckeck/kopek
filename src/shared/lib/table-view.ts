/**
 * The view of a desktop table: which columns are hidden and how the rows are sorted. The logic is pure (the
 * composable `use-table-view` wires it to the URL and to localStorage), so it is tested on its own.
 */

export type SortDir = 'asc' | 'desc'
export interface TableSort {
  id: string
  dir: SortDir
}

/** What a column says about itself: `locked` is the name column (it cannot be hidden), `sortable: false` opts out of sorting. */
export interface TableViewColumn {
  id: string
  locked?: boolean
  sortable?: boolean
}

export type SortValue = string | number | null | undefined

/** `?sort=col:dir` → a sort; an unknown column or direction is no sort. */
export function parseSort(raw: unknown, columns: readonly TableViewColumn[]): TableSort | null {
  const text = Array.isArray(raw) ? raw[0] : raw
  if (typeof text !== 'string') return null
  const [id, dir] = text.split(':')
  if (dir !== 'asc' && dir !== 'desc') return null
  return columns.some((column) => column.id === id && column.sortable !== false) ? { id, dir } : null
}

/** A sort as `col:dir`; `undefined` (no query parameter) when the sort is off. */
export function formatSort(sort: TableSort | null): string | undefined {
  return sort ? `${sort.id}:${sort.dir}` : undefined
}

/** A click on a header: the column goes ascending, then descending, then off; another column starts ascending. */
export function nextSort(current: TableSort | null, id: string): TableSort | null {
  if (current?.id !== id) return { id, dir: 'asc' }
  return current.dir === 'asc' ? { id, dir: 'desc' } : null
}

const empty = (value: SortValue): value is null | undefined => value === null || value === undefined || value === ''

function compare(left: string | number, right: string | number): number {
  if (typeof left === 'number' && typeof right === 'number') return left - right
  return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' })
}

/** A stable sorted copy; empty values stay at the end in either direction. Without a sort the rows keep their order. */
export function sortRows<Row>(
  rows: readonly Row[],
  sort: TableSort | null,
  values: Readonly<Record<string, (row: Row) => SortValue>>,
): Row[] {
  const read = sort ? values[sort.id] : undefined
  if (!sort || !read) return [...rows]
  const sign = sort.dir === 'asc' ? 1 : -1
  return rows
    .map((row, index) => ({ row, index, value: read(row) }))
    .sort((left, right) => {
      if (empty(left.value) || empty(right.value)) {
        return empty(left.value) === empty(right.value) ? left.index - right.index : empty(left.value) ? 1 : -1
      }
      return sign * compare(left.value, right.value) || left.index - right.index
    })
    .map((entry) => entry.row)
}

/** The hidden ids from storage text: a list of known, hideable columns, nothing else. */
export function parseHidden(raw: string | null, columns: readonly TableViewColumn[]): string[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (id): id is string => typeof id === 'string' && columns.some((column) => column.id === id && !column.locked),
    )
  } catch {
    return []
  }
}

/** Flips one column; a locked or unknown column never hides. */
export function toggleHidden(hidden: readonly string[], id: string, columns: readonly TableViewColumn[]): string[] {
  if (!columns.some((column) => column.id === id && !column.locked)) return [...hidden]
  return hidden.includes(id) ? hidden.filter((entry) => entry !== id) : [...hidden, id]
}
