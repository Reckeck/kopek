/** `What's new` of the last merged pages (Q49): the Operations views and the one account page. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_FEWER_PAGES_Q49: WhatsNewEntry[] = [
  {
    id: 'onePageViews',
    date: '2026-11-28',
    points: [
      { key: 'operations', route: 'transactions-calendar' },
      { key: 'bonuses', route: 'transactions-bonuses' },
      { key: 'account', route: 'wallet' },
      { key: 'settings', route: 'wallet-settings' },
    ],
  },
]
