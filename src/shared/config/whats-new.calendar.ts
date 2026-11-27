/** `What's new` of the one month calendar and the one month grid (owner, 27.11): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CALENDAR: WhatsNewEntry[] = [
  {
    id: 'monthCalendar',
    date: '2026-11-27',
    points: [
      { key: 'calendar', route: 'transactions-calendar' },
      { key: 'day', route: 'transactions-calendar' },
      { key: 'span', route: 'transactions-calendar' },
      { key: 'payments', route: 'money-payments-calendar' },
      { key: 'months', route: 'money' },
    ],
  },
]
