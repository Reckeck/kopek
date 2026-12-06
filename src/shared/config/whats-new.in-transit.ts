/** `What's new` of planned and in-transit money on Capital, an account and a goal (spec redesign-b v3.4, T110). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_IN_TRANSIT: WhatsNewEntry[] = [
  {
    id: 'inTransit',
    date: '2026-12-01',
    points: [
      { key: 'capital', route: 'money-wealth' },
      { key: 'account', route: 'wallet' },
      { key: 'home', route: 'dashboard' },
      { key: 'deposit', route: 'wallet' },
      { key: 'parts', route: 'money-operations' },
      { key: 'bills', route: 'dashboard' },
      { key: 'depositPartial', route: 'wallet' },
      { key: 'depositReturn', route: 'wallet' },
    ],
  },
]
