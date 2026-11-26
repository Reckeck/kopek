import { describe, expect, it } from 'vitest'

import { formatDayMonth } from '@/shared/lib/format'
import { categoryCfg, groupOf, groupReminders, reminderTag, reminderWhen, repeatLabel, withAuto } from './reminder'

const NOW = new Date('2026-11-26T12:00:00')
const make = (id: string, due_at: string, extra: Partial<Reminder> = {}) =>
  ({ id, text: id, due_at, done: false, muted: false, source: null, snoozed_until: null, ...extra }) as Reminder

describe('reminder groups', () => {
  it('puts a late reminder first, then today, later and done', () => {
    const groups = groupReminders(
      [
        make('later', '2026-12-01T09:00:00'),
        make('done', '2026-11-20T09:00:00', { done: true }),
        make('late', '2026-11-25T09:00:00'),
        make('today', '2026-11-26T18:00:00'),
      ],
      NOW,
    )
    expect(groups.map((group) => group.key)).toEqual(['overdue', 'today', 'later', 'done'])
  })

  it('hides a muted automatic reminder', () => {
    const muted = make('auto', '2026-12-01T09:00:00', {
      muted: true,
      source: { kind: 'goal_saving', id: 'x' } as ReminderSource,
    })
    expect(groupReminders([muted], NOW)).toEqual([])
  })

  it('counts the end of a snooze as the due time', () => {
    const snoozed = make('s', '2026-11-25T09:00:00', { snoozed_until: '2026-11-27T09:00:00' })
    expect(groupOf(snoozed, NOW)).toBe('later')
  })
})

/** The test locale is ru (src/test/setup.ts). */
describe('repeatLabel', () => {
  it('agrees the determiner with the unit', () => {
    expect(repeatLabel({ every: 1, unit: 'month' } as ReminderRepeat)).toBe('каждый месяц')
    expect(repeatLabel({ every: 1, unit: 'week' } as ReminderRepeat)).toBe('каждую неделю')
  })

  it('counts in Russian plural forms', () => {
    expect(repeatLabel({ every: 2, unit: 'month' } as ReminderRepeat)).toBe('каждые 2 месяца')
    expect(repeatLabel({ every: 5, unit: 'month' } as ReminderRepeat)).toBe('каждые 5 месяцев')
    expect(repeatLabel({ every: 11, unit: 'day' } as ReminderRepeat)).toBe('каждые 11 дней')
    expect(repeatLabel({ every: 21, unit: 'day' } as ReminderRepeat)).toBe('каждый 21 день')
  })
})

describe('reminder rows and automatic kinds', () => {
  it('says today and tomorrow with the time, a later day without it', () => {
    expect(reminderWhen(make('a', '2026-11-26T18:00:00'), NOW)).toBe('сегодня, 18:00')
    expect(reminderWhen(make('b', '2026-11-27T10:00:00'), NOW)).toBe('завтра, 10:00')
    expect(reminderWhen(make('c', '2026-12-14T10:00:00'), NOW)).toBe(formatDayMonth('2026-12-14T10:00:00'))
  })

  it('tags a hand-made reminder as mine', () => {
    expect(reminderTag(make('a', '2026-11-26T18:00:00'))).toBe('моё')
  })

  it('switches one category and keeps the others', () => {
    const settings = {
      system: true,
      hide_details_when_locked: false,
      default_time: '10:00',
      categories: [],
    } as NotificationSettings
    const loan = categoryCfg(settings, 'loan')
    expect(loan).toMatchObject({ lead_days: 1, auto_reminders: true })
    const next = withAuto(settings, loan, false)
    expect(categoryCfg(next, 'loan').auto_reminders).toBe(false)
    expect(categoryCfg(next, 'goal').lead_days).toBe(14)
  })
})
