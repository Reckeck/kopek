import { describe, expect, it } from 'vitest'

import { BOTTOM_FAB_CLASS } from './bottom-fab'

describe('bottom FAB', () => {
  it('is a 3.75rem circle, 1rem from the right and 1rem above the bar', () => {
    expect(BOTTOM_FAB_CLASS).toBe('absolute right-4 bottom-full mb-4 size-15 rounded-full')
  })
})
