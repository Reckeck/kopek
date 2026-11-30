/** `What's new` of Q132: archived sub-accounts look archived and come back from their own page. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ARCHIVED_SUBACCOUNTS: WhatsNewEntry[] = [
  {
    id: 'archivedSubaccounts',
    date: '2026-11-30',
    points: [
      { key: 'list', route: 'money-wealth' },
      { key: 'restore', route: 'money-wealth' },
    ],
  },
]
