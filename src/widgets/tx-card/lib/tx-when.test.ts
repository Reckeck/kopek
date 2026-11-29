import { describe, expect, it } from 'vitest'

import { dateFormat } from '@/shared/lib/format'

import { txWhen } from './tx-when'

const WORDS = { today: 'Сегодня', yesterday: 'Вчера' }
const NOW = new Date(2026, 10, 18, 15)
const day = (date: Date, year = false) =>
  dateFormat({ day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }).format(date)
const time = (date: Date) => dateFormat({ hour: '2-digit', minute: '2-digit' }).format(date)

describe('txWhen', () => {
  it('says yesterday and today with the date and the time (board 438825)', () => {
    const late = new Date(2026, 10, 17, 22, 14)
    expect(txWhen(late.toISOString(), WORDS, NOW)).toBe(`вчера, ${day(late)}, ${time(late)}`)
    const morning = new Date(2026, 10, 18, 9, 5)
    expect(txWhen(morning.toISOString(), WORDS, NOW)).toBe(`сегодня, ${day(morning)}, ${time(morning)}`)
  })

  it('an older day has no word; a past year is named', () => {
    const older = new Date(2026, 10, 16, 12, 30)
    expect(txWhen(older.toISOString(), WORDS, NOW)).toBe(`${day(older)}, ${time(older)}`)
    const past = new Date(2025, 2, 3, 10, 0)
    expect(txWhen(past.toISOString(), WORDS, NOW)).toBe(`${day(past, true).replace(/\s*г\.$/, '')}, ${time(past)}`)
  })
})
