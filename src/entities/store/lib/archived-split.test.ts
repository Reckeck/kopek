import { describe, expect, it } from 'vitest'

import { splitArchived } from './archived-split'

const row = (id: string, archived: boolean) => ({ id, store: { archived } })

describe('splitArchived', () => {
  it('keeps the order inside each part and moves archived rows apart', () => {
    const { live, archived } = splitArchived([row('a', true), row('b', false), row('c', true), row('d', false)])
    expect(live.map((entry) => entry.id)).toEqual(['b', 'd'])
    expect(archived.map((entry) => entry.id)).toEqual(['a', 'c'])
  })

  it('reads an empty list as two empty parts', () => {
    expect(splitArchived([])).toEqual({ live: [], archived: [] })
  })
})
