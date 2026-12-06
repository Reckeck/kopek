/** `What's new` of the category picker and the limit bar (28.11): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CATEGORY_PICKER: WhatsNewEntry[] = [
  {
    id: 'categoryPicker',
    date: '2026-11-28',
    points: [
      { key: 'chips', route: 'money-operations' },
      { key: 'overLimit', route: 'money' },
    ],
  },
]
