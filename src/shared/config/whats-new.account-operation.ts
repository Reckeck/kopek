/** `What's new`: «Операция» on an account page and the phone «+» there (owner request): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ACCOUNT_OPERATION: WhatsNewEntry[] = [
  {
    id: 'accountOperation',
    date: '2026-12-02',
    points: [{ key: 'chip', route: 'wallet' }],
  },
]
