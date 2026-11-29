import { describe, expect, it } from 'vitest'

import { openedAt } from './opened-at'

describe('openedAt', () => {
  const now = new Date('2026-11-18T10:00:00')
  const seconds = (iso: string) => String(new Date(iso).getTime() / 1000)

  it('says yesterday in words and an older day by date', () => {
    expect(openedAt(seconds('2026-11-17T23:10:00'), 'ru', now)).toBe('вчера, 23:10')
    expect(openedAt(seconds('2026-11-12T18:40:00'), 'ru', now)).toBe('12 ноября, 18:40')
  })

  it('is empty without a date', () => {
    expect(openedAt('0', 'ru', now)).toBe('')
  })
})
