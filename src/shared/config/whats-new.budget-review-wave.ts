/** `What's new` of the budget leftovers wave: «Итоги» subcategories and filter, per-currency day totals. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BUDGET_REVIEW_WAVE: WhatsNewEntry[] = [
  {
    id: 'budgetReviewWave',
    date: '2026-12-25',
    points: [
      { key: 'subcategories', route: 'money-review' },
      { key: 'filter', route: 'money-review' },
      { key: 'currencies', route: 'money-operations' },
    ],
  },
]
