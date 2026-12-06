/** `What's new` of «Разложить по счетам» of an income (spec redesign-b B8-B11, T86). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_INCOME_SPLIT: WhatsNewEntry[] = [
  {
    id: 'incomeSplit',
    date: '2026-12-01',
    points: [
      { key: 'card', route: 'money-operations' },
      { key: 'edit', route: 'money-operations' },
    ],
  },
]
