import { describe, expect, it } from 'vitest'

import { quickDue } from './when-presets'

describe('quick due', () => {
  const now = new Date(2026, 10, 30, 23, 55)

  it('moves ten minutes and an hour on, across midnight', () => {
    expect(quickDue('tenMinutes', now)).toEqual({ date: '2026-12-01', time: '00:05' })
    expect(quickDue('hour', now)).toEqual({ date: '2026-12-01', time: '00:55' })
  })

  it('sets tomorrow at nine', () => {
    expect(quickDue('tomorrow', now)).toEqual({ date: '2026-12-01', time: '09:00' })
  })
})
