/** `What's new`, owner queue Q123 (30.11): a skipped run of a repeat is recorded from the journal. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BOOK_SKIPPED: WhatsNewEntry[] = [
  {
    id: 'bookSkipped',
    date: '2026-11-30',
    points: [{ key: 'journal', route: 'automations-journal' }],
  },
]
