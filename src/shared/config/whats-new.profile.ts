/** `What's new` of the profile menu (Q70) and its earlier vault card, «Инструменты» and «Курсы» (owner, 27.11, Q18/Q20): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_PROFILE: WhatsNewEntry[] = [
  // Q70: the vault card merged into one list of rows.
  {
    id: 'profileMenu',
    date: '2026-11-29',
    points: [
      { key: 'list', route: 'dashboard' },
      { key: 'backup', route: 'dashboard' },
    ],
  },
  {
    id: 'profileCard',
    date: '2026-11-27',
    points: [
      { key: 'card', route: 'dashboard' },
      { key: 'rows', route: 'dashboard' },
      { key: 'tools', route: 'tools' },
      { key: 'rates', route: 'settings-rates' },
    ],
  },
]
