/** `What's new`, owner queue Q125 (30.11): an exchange received on several wallets in one operation. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_EXCHANGE_SPLIT: WhatsNewEntry[] = [
  {
    id: 'exchangeSplit',
    date: '2026-11-30',
    points: [{ key: 'parts', route: 'money-operations' }],
  },
]
