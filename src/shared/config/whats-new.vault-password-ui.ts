/** `What's new`: the vault password can be set and removed in Settings again (it was lost with the old pages). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_VAULT_PASSWORD_UI: WhatsNewEntry[] = [
  {
    id: 'vaultPasswordUi',
    date: '2026-12-01',
    points: [{ key: 'rows', route: 'settings' }],
  },
]
