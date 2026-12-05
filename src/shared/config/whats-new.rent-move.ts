/** `What's new`: moving rent to another room of the same company, with a credit for the old room. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_RENT_MOVE: WhatsNewEntry[] = [
  {
    id: 'rentMove',
    date: '2026-12-05',
    points: [{ key: 'move', route: 'money-wealth' }],
  },
]
