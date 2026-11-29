import { describe, expect, it } from 'vitest'

import { moveRule, orderedIds, replaceId } from './rule-order'

const rule = (id: string, order: number): CategorizationRule => ({
  id,
  pattern: id,
  category: 'taxi',
  active: true,
  order,
})

describe('rule order', () => {
  it('reads the ids in the order the rules run', () => {
    expect(orderedIds([rule('b', 1), rule('a', 0), rule('c', 2)])).toEqual(['a', 'b', 'c'])
  })

  it('moves a rule one place and stops at the ends', () => {
    expect(moveRule(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moveRule(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(moveRule(['a', 'b', 'c'], 'a', -1)).toBeNull()
    expect(moveRule(['a', 'b', 'c'], 'c', 1)).toBeNull()
    expect(moveRule(['a'], 'x', 1)).toBeNull()
  })

  it('puts a re-created rule back in the place of the deleted one', () => {
    expect(replaceId(['a', 'b', 'c'], 'b', 'n')).toEqual(['a', 'n', 'c'])
    expect(replaceId(['a', 'c', 'n'], 'b', 'n')).toEqual(['a', 'c', 'n'])
  })
})
