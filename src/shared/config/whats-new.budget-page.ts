/** `What's new` of the reworked Budget page (budget rework, 2026-12-05): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BUDGET_PAGE: WhatsNewEntry[] = [
  {
    id: 'budgetPage',
    date: '2026-12-05',
    points: [
      { key: 'bar', route: 'money' },
      { key: 'automations', route: 'money' },
      { key: 'todo', route: 'money' },
      { key: 'categories', route: 'money' },
      { key: 'structure', route: 'money' },
    ],
  },
]
