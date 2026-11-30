/** `What's new` of a category's «Период по умолчанию» (spec redesign-b B3, T84). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CATEGORY_PERIOD_RULE: WhatsNewEntry[] = [
  {
    id: 'categoryPeriodRule',
    date: '2026-12-01',
    points: [{ key: 'rule', route: 'money-categories' }],
  },
]
