/** `What's new` of the links pass (Q9, 28.11): every named entity and every total leads to it; its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ENTITY_LINKS: WhatsNewEntry[] = [
  {
    id: 'entityLinks',
    date: '2026-11-28',
    points: [
      { key: 'card', route: 'money-operations' },
      { key: 'rows', route: 'money-operations' },
      { key: 'figures', route: 'dashboard' },
      { key: 'regular', route: 'money-regular' },
    ],
  },
]
