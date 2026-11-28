/** `What's new` of «Запустить задним числом» and «Догнать пропущенные» (owner queue Q62): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BACKDATE: WhatsNewEntry[] = [
  {
    id: 'backdate',
    date: '2026-11-29',
    points: [
      { key: 'once', route: 'automations' },
      { key: 'catchUp', route: 'automations' },
    ],
  },
]
