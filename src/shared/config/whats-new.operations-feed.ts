/** `What's new`: the one operations feed embedded across pages, the card in the page's panel (budget rework, W1). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OPERATIONS_FEED: WhatsNewEntry[] = [
  {
    id: 'operationsFeed',
    date: '2026-12-06',
    points: [{ key: 'chip', route: 'wallet' }],
  },
  {
    id: 'feedDays',
    date: '2026-12-07',
    points: [
      { key: 'totals', route: 'wallet' },
      { key: 'step', route: 'money-operations' },
    ],
  },
]
