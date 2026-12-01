/** `What's new`: the vault transfer between devices, back in the new interface. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_VAULT_TRANSFER: WhatsNewEntry[] = [
  {
    id: 'vaultTransferBack',
    date: '2026-12-01',
    points: [
      { key: 'unlock', route: 'unlock' },
      { key: 'send', route: 'settings:sync:sync-transfer' },
    ],
  },
]
