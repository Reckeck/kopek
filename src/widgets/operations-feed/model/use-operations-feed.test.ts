import { describe, expect, it } from 'vitest'

import { FEED_STEP, feedWindow } from './use-operations-feed'

describe('feed window', () => {
  it('shows the first rows and offers a step more', () => {
    expect(feedWindow(100, 64, 5)).toEqual({ shown: 5, next: FEED_STEP })
  })

  it('offers only what is left', () => {
    expect(feedWindow(64, 64, 55)).toEqual({ shown: 55, next: 9 })
    expect(feedWindow(3, 3, 5)).toEqual({ shown: 3, next: 0 })
  })

  it('waits for the next page: shows what is loaded, still offers more', () => {
    expect(feedWindow(100, 250, 105)).toEqual({ shown: 100, next: FEED_STEP })
  })
})
