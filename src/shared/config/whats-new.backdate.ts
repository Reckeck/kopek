/** `What's new` of «Задним числом…» (owner queue Q62; one action with the catch-up since Q88): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BACKDATE: WhatsNewEntry[] = [
  {
    id: 'backdate',
    date: '2026-11-29',
    points: [
      { key: 'once', route: 'automations' },
      { key: 'schedule', route: 'automations' },
    ],
  },
]
