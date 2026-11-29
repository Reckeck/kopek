/** `What's new` of the currency inside the amount field (owner queue Q98, the second pass Q105). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_MONEY_INPUT: WhatsNewEntry[] = [
  {
    id: 'moneyInput',
    date: '2026-11-29',
    points: [
      { key: 'field', route: 'dashboard' },
      { key: 'reconcile', route: 'wallet' },
      { key: 'transfer', route: 'dashboard' },
      { key: 'forms', route: 'money' },
    ],
  },
]
