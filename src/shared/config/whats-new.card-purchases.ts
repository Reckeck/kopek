/** `What's new`, card-fx: the purchases by the card of a followed exchange. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CARD_PURCHASES: WhatsNewEntry[] = [
  {
    id: 'cardPurchases',
    date: '2026-12-11',
    points: [
      { key: 'budget', route: 'money' },
      { key: 'loss', route: 'transactions-conversion' },
      { key: 'attach', route: 'money-operations' },
      { key: 'journal', route: 'money-operations' },
    ],
  },
]
