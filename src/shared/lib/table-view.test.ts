import { describe, expect, it } from 'vitest'

import {
  formatSort,
  nextSort,
  parseHidden,
  parseSort,
  sortRows,
  toggleHidden,
  type TableViewColumn,
} from './table-view'

const columns: TableViewColumn[] = [{ id: 'name', locked: true }, { id: 'debt' }, { id: 'note', sortable: false }]

describe('table sort', () => {
  it('goes ascending, descending, then off, and restarts on another column', () => {
    const first = nextSort(null, 'name')
    expect(first).toEqual({ id: 'name', dir: 'asc' })
    const second = nextSort(first, 'name')
    expect(second).toEqual({ id: 'name', dir: 'desc' })
    expect(nextSort(second, 'name')).toBeNull()
    expect(nextSort(second, 'debt')).toEqual({ id: 'debt', dir: 'asc' })
  })

  it('reads and writes ?sort=col:dir, ignoring what is unknown', () => {
    expect(parseSort('debt:desc', columns)).toEqual({ id: 'debt', dir: 'desc' })
    expect(parseSort(['debt:asc'], columns)).toEqual({ id: 'debt', dir: 'asc' })
    expect(parseSort('debt:up', columns)).toBeNull()
    expect(parseSort('ghost:asc', columns)).toBeNull()
    expect(parseSort('note:asc', columns)).toBeNull()
    expect(parseSort(undefined, columns)).toBeNull()
    expect(formatSort({ id: 'debt', dir: 'desc' })).toBe('debt:desc')
    expect(formatSort(null)).toBeUndefined()
  })

  it('sorts numbers and text naturally, keeps empty values last in both directions, and is stable', () => {
    const rows = [
      { name: 'b2', debt: 5 },
      { name: 'b10', debt: null },
      { name: 'a', debt: 5 },
      { name: 'c', debt: -3 },
    ]
    const values = { name: (row: (typeof rows)[number]) => row.name, debt: (row: (typeof rows)[number]) => row.debt }
    expect(sortRows(rows, { id: 'name', dir: 'asc' }, values).map((row) => row.name)).toEqual(['a', 'b2', 'b10', 'c'])
    expect(sortRows(rows, { id: 'debt', dir: 'asc' }, values).map((row) => row.name)).toEqual(['c', 'b2', 'a', 'b10'])
    expect(sortRows(rows, { id: 'debt', dir: 'desc' }, values).map((row) => row.name)).toEqual(['b2', 'a', 'c', 'b10'])
    expect(sortRows(rows, null, values)).toEqual(rows)
  })
})

describe('table columns', () => {
  it('keeps only known, hideable columns from storage', () => {
    expect(parseHidden('["debt","name","ghost",3]', columns)).toEqual(['debt'])
    expect(parseHidden('not json', columns)).toEqual([])
    expect(parseHidden(null, columns)).toEqual([])
  })

  it('flips a column, but never the name column', () => {
    expect(toggleHidden([], 'debt', columns)).toEqual(['debt'])
    expect(toggleHidden(['debt'], 'debt', columns)).toEqual([])
    expect(toggleHidden([], 'name', columns)).toEqual([])
    expect(toggleHidden([], 'ghost', columns)).toEqual([])
  })
})
