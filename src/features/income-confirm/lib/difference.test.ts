import { describe, expect, it } from 'vitest'

import { differenceOf } from './difference'

describe('differenceOf', () => {
  it('says less or more and by how much', () => {
    expect(differenceOf('120000', '118500')).toEqual({ side: 'less', by: '1500' })
    expect(differenceOf('120000', '121000')).toEqual({ side: 'more', by: '1000' })
  })

  it('is nothing for the same amount or no amount yet', () => {
    expect(differenceOf('120000', '120000')).toBeNull()
    expect(differenceOf('120000', '')).toBeNull()
  })
})
