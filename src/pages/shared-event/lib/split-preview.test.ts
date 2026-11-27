import { describe, expect, it } from 'vitest'

import { splitPreview } from './split-preview'

describe('split preview', () => {
  it('cuts the sum equally and gives the leftover steps to the first people', () => {
    expect(splitPreview(3200, [1, 1, 1, 0])).toEqual([1067, 1067, 1066, 0])
  })

  it('rounds to the event step', () => {
    expect(splitPreview(3200, [1, 1, 1], 10)).toEqual([1070, 1070, 1060])
  })

  it('weighs by units', () => {
    expect(splitPreview(1200, [3, 5, 0])).toEqual([450, 750, 0])
  })

  it('gives nothing for no sum or nobody', () => {
    expect(splitPreview(0, [1, 1])).toEqual([0, 0])
    expect(splitPreview(100, [0, 0])).toEqual([0, 0])
  })
})
