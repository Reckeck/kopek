import { describe, expect, it } from 'vitest'

import { AUTOLOCK_MINUTES, AUTOLOCK_NEVER, AUTOLOCK_ON_HIDE, autolockChoice } from './autolock'

describe('autolockChoice', () => {
  it('is the minutes while the lock is on, «never» while it is off', () => {
    expect(autolockChoice({ enabled: true, minutes: 15 })).toBe('15')
    expect(autolockChoice({ enabled: false, minutes: 15 })).toBe(AUTOLOCK_NEVER)
  })

  it('reads 0 minutes as «at once on minimising» (board 1037783)', () => {
    expect(autolockChoice({ enabled: true, minutes: 0 })).toBe(AUTOLOCK_ON_HIDE)
    expect(autolockChoice({ enabled: false, minutes: 0 })).toBe(AUTOLOCK_NEVER)
  })

  it('offers one minute before the 5-60 range', () => {
    expect(AUTOLOCK_MINUTES[0]).toBe(1)
    expect(AUTOLOCK_MINUTES.slice(1).every((minutes) => minutes >= 5 && minutes <= 60)).toBe(true)
  })
})
