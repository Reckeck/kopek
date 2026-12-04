/** `What's new` of the one month sheet for utilities and rent (owner 2026-12-04): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_UTILITY_MONTH: WhatsNewEntry[] = [
  {
    id: 'utility-month',
    date: '2026-12-05',
    points: [
      { key: 'sheet', route: 'money-utilities' },
      { key: 'readings', route: 'money-utilities' },
    ],
  },
]
