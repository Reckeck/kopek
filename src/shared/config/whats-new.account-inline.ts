/** `What's new` of the account's settings on its page and its interest (owner queue Q68, Q69): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ACCOUNT_INLINE: WhatsNewEntry[] = [
  {
    id: 'accountInline',
    date: '2026-11-29',
    points: [
      { key: 'settings', route: 'wallet' },
      { key: 'interest', route: 'wallet' },
      { key: 'create', route: 'wallet' },
    ],
  },
]
