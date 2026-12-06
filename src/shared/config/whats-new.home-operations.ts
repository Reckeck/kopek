/** `What's new`, utilities-redesign U1: a home's operations include its rent and utility bills. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_HOME_OPERATIONS: WhatsNewEntry[] = [
  {
    id: 'homeOperations',
    date: '2026-12-04',
    points: [
      { key: 'list', route: 'money-wealth' },
      { key: 'journal', route: 'money-operations' },
    ],
  },
]
