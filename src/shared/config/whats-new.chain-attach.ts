/** `What's new`, owner queue 29.11 (Q79): operations go into chains that already exist, move between them, leave them. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CHAIN_ATTACH: WhatsNewEntry[] = [
  {
    id: 'chainAttach',
    date: '2026-11-29',
    points: [
      { key: 'card', route: 'money-operations' },
      { key: 'chain', route: 'money-operations' },
      { key: 'bulk', route: 'money-operations' },
    ],
  },
]
