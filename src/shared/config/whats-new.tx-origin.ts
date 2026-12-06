/** `What's new`, owner queue 29.11 (Q111): operations the app made are marked in lists, in the card and in the filter. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_TX_ORIGIN: WhatsNewEntry[] = [
  {
    id: 'txOrigin',
    date: '2026-11-29',
    points: [
      { key: 'rows', route: 'dashboard' },
      { key: 'card', route: 'money-operations' },
      { key: 'filter', route: 'money-operations' },
    ],
  },
]
