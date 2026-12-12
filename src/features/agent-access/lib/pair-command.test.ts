import { describe, expect, it } from 'vitest'

import { groupCode } from './pair-command'

describe('groupCode', () => {
  it('reads six digits in two groups', () => {
    expect(groupCode('314159')).toBe('314 159')
  })
  it('leaves anything else as it is', () => {
    expect(groupCode('12345')).toBe('12345')
  })
})
