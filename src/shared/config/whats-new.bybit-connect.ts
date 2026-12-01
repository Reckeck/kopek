/** `What's new` of the Bybit connection on the exchange wallet's settings (restored after the old pages were removed). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BYBIT_CONNECT: WhatsNewEntry[] = [
  {
    id: 'bybitConnect',
    date: '2026-12-01',
    points: [
      { key: 'key', route: 'wallet' },
      { key: 'import', route: 'wallet' },
    ],
  },
]
