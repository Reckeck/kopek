/** `What's new`, utilities-redesign U4/U5: a rent's contract (term, pages, reminder) and its company. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_RENT_CONTRACT: WhatsNewEntry[] = [
  {
    id: 'rentContract',
    date: '2026-12-05',
    points: [
      { key: 'contract', route: 'money-wealth' },
      { key: 'company', route: 'money-wealth' },
    ],
  },
]
