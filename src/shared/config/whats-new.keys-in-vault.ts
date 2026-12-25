/** `What's new` of the exchange keys moving into the vault (keys-in-vault, ADR-0001). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_KEYS_IN_VAULT: WhatsNewEntry[] = [
  {
    id: 'keysInVault',
    date: '2026-12-26',
    points: [{ key: 'sync' }, { key: 'hint', route: 'wallet' }],
  },
]
