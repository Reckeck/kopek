/** `What's new`, owner queue Q107 (29.11): the day's shared spending, «Отменить» of an edit, an account's other automations. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_LEFTOVERS_29: WhatsNewEntry[] = [
  {
    id: 'leftovers29',
    date: '2026-11-29',
    points: [
      { key: 'shares', route: 'transactions-calendar' },
      { key: 'editUndo', route: 'money-operations' },
      { key: 'accountAutomations', route: 'wallet' },
    ],
  },
]
