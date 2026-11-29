/** `What's new` of the interest payout day and its check (owner queue Q110): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_INTEREST_CHECK: WhatsNewEntry[] = [
  {
    id: 'interestCheck',
    date: '2026-11-29',
    points: [
      { key: 'day', route: 'wallet' },
      { key: 'ask', route: 'dashboard' },
    ],
  },
]
