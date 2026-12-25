/** `What's new` of the delete dialog that lists what still holds an account: its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_DELETE_LINKS: WhatsNewEntry[] = [
  {
    // Owner 13.12: a property's rent and utility items stayed behind when it was archived or deleted.
    id: 'propertyItems',
    date: '2026-12-13',
    points: [
      { key: 'archive', route: 'wallet' },
      { key: 'delete', route: 'wallet' },
      { key: 'utilities', route: 'money-upcoming' },
    ],
  },
  {
    // Owner 11.12: «при удалении отображать какие ссылки остались».
    id: 'deleteLinks',
    date: '2026-12-11',
    points: [
      { key: 'list', route: 'wallet' },
      { key: 'history', route: 'wallet' },
    ],
  },
]
