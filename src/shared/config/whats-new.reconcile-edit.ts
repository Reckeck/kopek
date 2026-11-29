/** `What's new` of «Изменить сверку» (owner queue Q60): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_RECONCILE_EDIT: WhatsNewEntry[] = [
  {
    id: 'reconcileEdit',
    date: '2026-11-29',
    points: [
      { key: 'edit', route: 'transactions' },
      { key: 'reasons', route: 'transactions' },
    ],
  },
]
