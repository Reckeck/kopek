/** `What's new` of the reading counted from the paid sum and the meter block of the month sheet (owner 2026-12-17). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_UTILITY_METER_SUM: WhatsNewEntry[] = [
  {
    id: 'utility-meter-sum',
    date: '2026-12-17',
    points: [
      { key: 'sum', route: 'money-utilities' },
      { key: 'block', route: 'money-utilities' },
      { key: 'mismatch', route: 'money-utilities' },
      { key: 'card', route: 'money-utilities' },
      { key: 'backfill', route: 'money-utilities' },
    ],
  },
]
