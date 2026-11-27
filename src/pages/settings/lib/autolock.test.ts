import { describe, expect, it } from 'vitest'

import { AUTOLOCK_NEVER, autolockChoice } from './autolock'

describe('autolockChoice', () => {
  it('is the minutes while the lock is on, «never» while it is off', () => {
    expect(autolockChoice({ enabled: true, minutes: 15 })).toBe('15')
    expect(autolockChoice({ enabled: false, minutes: 15 })).toBe(AUTOLOCK_NEVER)
  })
})
