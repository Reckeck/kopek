/** `What's new` of the account settings and sub-accounts («Цвет и заметка», «Новый субсчёт»): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ACCOUNT_SETTINGS: WhatsNewEntry[] = [
  {
    id: 'accountSettings',
    date: '2026-11-27',
    points: [
      { key: 'color', route: 'wallet-settings' },
      { key: 'subAccount', route: 'wallet' },
      { key: 'cash', route: 'wallet' },
    ],
  },
]
