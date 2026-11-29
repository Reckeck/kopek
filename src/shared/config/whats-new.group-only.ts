/** `What's new` of the main balance switched off (owner queue Q61): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_GROUP_ONLY: WhatsNewEntry[] = [
  {
    id: 'groupOnly',
    date: '2026-11-29',
    points: [
      { key: 'off', route: 'money-wealth' },
      { key: 'rules', route: 'money-wealth' },
    ],
  },
]
