/** `What's new` of linked records (spec redesign-b B8, Linked records, T90). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_LINKED_INCOME: WhatsNewEntry[] = [
  {
    id: 'linkedIncome',
    date: '2026-12-01',
    points: [
      { key: 'row', route: 'money-operations' },
      { key: 'group', route: 'money-operations' },
    ],
  },
]
