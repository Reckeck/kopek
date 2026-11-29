/** `What's new` of the amount's currency on a bank account (owner queue Q71) and of an account in its own currency (Q72). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_QUICK_CURRENCY: WhatsNewEntry[] = [
  {
    id: 'accountCurrency',
    date: '2026-11-29',
    points: [
      { key: 'page', route: 'wallet' },
      { key: 'settings', route: 'wallet' },
      { key: 'repeat', route: 'dashboard' },
    ],
  },
  {
    id: 'quickCurrency',
    date: '2026-11-29',
    points: [
      { key: 'bank', route: 'dashboard' },
      { key: 'transfer', route: 'dashboard' },
      { key: 'edit', route: 'dashboard' },
    ],
  },
]
