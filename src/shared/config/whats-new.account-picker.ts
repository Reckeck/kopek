/** `What's new` of the compact account picker (owner, Q27): a tree of accounts, folding, keyboard; menus centred (Q30). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ACCOUNT_PICKER: WhatsNewEntry[] = [
  {
    id: 'accountPicker',
    date: '2026-11-27',
    points: [
      { key: 'tree', route: 'money-operations' },
      { key: 'keys', route: 'money-operations' },
    ],
  },
]
