import { describe, expect, it } from 'vitest'

import { holdsOwnMoney, isGroupOnly } from './store-group'

const position = (quantity: string) => ({ quantity }) as StorePosition

describe('store group (Q61)', () => {
  it('reads a missing flag as an account that holds its own money', () => {
    expect(isGroupOnly({ group_only: true })).toBe(true)
    expect(isGroupOnly({ group_only: false })).toBe(false)
    expect(isGroupOnly(null)).toBe(false)
  })

  it('counts any own position that is not zero, futures included', () => {
    expect(holdsOwnMoney({ positions: [position('0')], open_positions: [] })).toBe(false)
    expect(holdsOwnMoney({ positions: [position('0'), position('-3')], open_positions: [] })).toBe(true)
    expect(holdsOwnMoney({ positions: [], open_positions: [position('0.1')] })).toBe(true)
  })
})
