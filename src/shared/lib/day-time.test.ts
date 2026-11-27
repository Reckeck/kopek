import { describe, expect, it } from 'vitest'

import { dayAndTime, dayWord } from './day-time'

describe('day-time', () => {
  const now = new Date('2026-11-18T10:00:00')

  it('says today and yesterday in words, an older day by date', () => {
    expect(dayWord(new Date('2026-11-18T08:00:00'), 'ru', now)).toBe('сегодня')
    expect(dayAndTime(new Date('2026-11-17T23:10:00'), 'ru', now)).toBe('вчера, 23:10')
    expect(dayAndTime(new Date('2026-11-12T18:40:00'), 'ru', now)).toBe('12 ноября, 18:40')
  })
})
