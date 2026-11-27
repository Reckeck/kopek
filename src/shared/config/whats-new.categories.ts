/** `What's new` of «Категории и правила» (boards 528789, 994844): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CATEGORIES: WhatsNewEntry[] = [
  {
    id: 'categoriesScreen',
    date: '2026-11-27',
    points: [
      { key: 'page', route: 'money-categories' },
      { key: 'actions', route: 'money-categories' },
      { key: 'rules', route: 'money-categories' },
      { key: 'delete', route: 'money-categories' },
    ],
  },
]
