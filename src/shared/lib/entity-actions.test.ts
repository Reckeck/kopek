import { describe, expect, it } from 'vitest'

import { entityActions } from './entity-actions'

describe('entityActions areas', () => {
  it('leaves «new alert» to the advanced level', () => {
    const action = entityActions('asset').find((entry) => entry.id === 'new-alert')
    expect(action?.area).toBe('advanced')
  })

  it('gates nothing else of a coin', () => {
    expect(entityActions('asset').filter((entry) => entry.area !== undefined)).toHaveLength(1)
  })
})
