/** `What's new` of Home «Настроить» and «Посмотреть на примере» (spec redesign A, 04 Home). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_HOME_LAYOUT: WhatsNewEntry[] = [
  {
    id: 'homeLayout',
    date: '2026-12-01',
    points: [
      { key: 'customize', route: 'dashboard' },
      { key: 'sandbox', route: 'dashboard' },
    ],
  },
]
