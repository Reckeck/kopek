/** `What's new` of the right-click menu on every row that stands for something (owner, 27.11): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CONTEXT_MENU: WhatsNewEntry[] = [
  {
    id: 'contextMenu',
    date: '2026-11-27',
    points: [
      { key: 'rows', route: 'dashboard' },
      { key: 'operations', route: 'money-wealth' },
      { key: 'touch', route: 'contacts' },
    ],
  },
]
