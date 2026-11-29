/** `What's new` of «Настройки» (mockup page 12): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_SETTINGS: WhatsNewEntry[] = [
  {
    id: 'settingsScreen',
    date: '2026-11-27',
    points: [
      { key: 'page', route: 'settings' },
      { key: 'security', route: 'settings-security' },
      { key: 'backups', route: 'settings-backups' },
      { key: 'sync', route: 'settings-sync' },
    ],
  },
]
