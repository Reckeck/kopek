import { describe, expect, it } from 'vitest'

import { WEEK_REMINDER_HOUR, weekReminder } from './week-reminder'

describe('weekReminder', () => {
  it('is due a week later at the morning hour, once, without «Pay»', () => {
    const now = new Date(2026, 10, 28, 23, 40)
    const input = weekReminder('Напомнить Олегу о долге', now)
    const due = new Date(input.due_at)
    expect(due.getFullYear()).toBe(2026)
    expect(due.getMonth()).toBe(11)
    expect(due.getDate()).toBe(5)
    expect(due.getHours()).toBe(WEEK_REMINDER_HOUR)
    expect(due.getMinutes()).toBe(0)
    expect(input.repeat).toBeNull()
    expect(input.text).toBe('Напомнить Олегу о долге')
  })
})
