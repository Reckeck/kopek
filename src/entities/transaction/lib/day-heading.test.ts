import { describe, expect, it } from 'vitest'

import { dateFormat } from '@/shared/lib/format'

import { dayHeading, shortDay } from './day-heading'

/** The UI language's own `18 ноября` / `November 18`. */
const dayMonth = (date: Date) => dateFormat({ day: 'numeric', month: 'long' }).format(date)

const WORDS = { today: 'Сегодня', yesterday: 'Вчера' }
const NOW = new Date(2026, 10, 18, 9, 30)

describe('dayHeading', () => {
  it('names today and yesterday, else the weekday', () => {
    expect(dayHeading('2026-11-18', WORDS, NOW)).toBe(`Сегодня, ${dayMonth(new Date(2026, 10, 18))}`)
    expect(dayHeading('2026-11-17', WORDS, NOW)).toBe(`Вчера, ${dayMonth(new Date(2026, 10, 17))}`)
    const weekday = dateFormat({ weekday: 'long' }).format(new Date(2026, 10, 16))
    expect(dayHeading('2026-11-16', WORDS, NOW).toLowerCase()).toBe(
      `${weekday}, ${dayMonth(new Date(2026, 10, 16))}`.toLowerCase(),
    )
  })
})

describe('shortDay', () => {
  it('is lower case today and yesterday, else the day and month', () => {
    expect(shortDay(new Date(2026, 10, 18, 22).toISOString(), WORDS, NOW)).toBe('сегодня')
    expect(shortDay(new Date(2026, 10, 17, 8).toISOString(), WORDS, NOW)).toBe('вчера')
    expect(shortDay(new Date(2026, 10, 5, 12).toISOString(), WORDS, NOW)).toBe(dayMonth(new Date(2026, 10, 5)))
  })
})
