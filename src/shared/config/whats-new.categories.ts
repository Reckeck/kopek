/** `What's new` of «Категории и правила» (boards 528789, 994844): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CATEGORIES: WhatsNewEntry[] = [
  {
    id: 'categoryScale',
    date: '2026-11-28',
    points: [
      { key: 'search', route: 'money-categories' },
      { key: 'collapse', route: 'money-categories' },
    ],
  },
  {
    id: 'categoryRules',
    date: '2026-11-28',
    points: [
      { key: 'panel', route: 'money-categories' },
      { key: 'column', route: 'money-categories' },
    ],
  },
  {
    id: 'subcategories',
    date: '2026-11-27',
    points: [
      { key: 'tree', route: 'money-categories' },
      { key: 'pick', route: 'money-categories' },
      { key: 'budget', route: 'money' },
    ],
  },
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
