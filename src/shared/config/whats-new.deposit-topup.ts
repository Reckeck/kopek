/** `What's new` of a deposit's top-up window (owner queue Q99): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_DEPOSIT_TOPUP: WhatsNewEntry[] = [
  { id: 'depositTopup', date: '2026-11-29', points: [{ key: 'window', route: 'wallet' }] },
]
