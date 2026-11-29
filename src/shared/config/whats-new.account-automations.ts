/** `What's new` of the account's own automations (owner queue Q103): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ACCOUNT_AUTOMATIONS: WhatsNewEntry[] = [
  {
    id: 'accountAutomations',
    date: '2026-11-29',
    points: [
      { key: 'card', route: 'wallet' },
      { key: 'filter', route: 'automations' },
    ],
  },
]
