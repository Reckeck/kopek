/** `What's new`: the month sheet reaches the current month and holds the rent as a line (owner 2026-12-17). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BILL_MONTH: WhatsNewEntry[] = [
  {
    id: 'billMonth',
    date: '2026-12-17',
    points: [
      { key: 'current', route: 'money-utilities' },
      { key: 'rent', route: 'wallet' },
    ],
  },
]
