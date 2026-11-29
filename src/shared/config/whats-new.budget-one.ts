/** `What's new` of the one Budget page (owner, 27.11, Q36): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BUDGET_ONE: WhatsNewEntry[] = [
  {
    id: 'budgetOne',
    date: '2026-11-27',
    points: [
      { key: 'page', route: 'money' },
      { key: 'edit', route: 'money' },
      { key: 'settings', route: 'money' },
      { key: 'history', route: 'money' },
    ],
  },
]
