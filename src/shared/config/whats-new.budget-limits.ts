/** `What's new` of the budget by category, pace and months (27.11): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BUDGET_LIMITS: WhatsNewEntry[] = [
  {
    id: 'budgetCategory',
    date: '2026-11-27',
    points: [
      { key: 'category', route: 'money' },
      { key: 'overspend', route: 'money' },
      { key: 'where', route: 'money-where' },
    ],
  },
  {
    id: 'budgetPace',
    date: '2026-11-27',
    points: [
      { key: 'pace', route: 'money-pace' },
      { key: 'limit', route: 'money' },
      { key: 'limits', route: 'money' },
    ],
  },
  {
    id: 'budgetMonth',
    date: '2026-11-27',
    points: [
      { key: 'categories', route: 'money' },
      { key: 'transfers', route: 'money' },
      { key: 'plan', route: 'money' },
      { key: 'months', route: 'money' },
    ],
  },
]
