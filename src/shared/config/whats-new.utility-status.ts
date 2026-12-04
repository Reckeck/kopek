/** `What's new`, utilities-status U2: the month's status per item on a home's page, its sheet on the picked month. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_UTILITY_STATUS: WhatsNewEntry[] = [
  {
    id: 'utility-status',
    date: '2026-12-05',
    points: [
      { key: 'strip', route: 'wallet' },
      { key: 'rows', route: 'wallet' },
    ],
  },
]
