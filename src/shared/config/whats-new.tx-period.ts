/** `What's new` of the period in an operation's card (spec redesign-b, Operation detail, T82). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_TX_PERIOD: WhatsNewEntry[] = [
  {
    id: 'txPeriod',
    date: '2026-12-01',
    points: [{ key: 'card', route: 'money-operations' }],
  },
]
