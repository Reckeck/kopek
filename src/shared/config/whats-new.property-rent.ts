/** `What's new` of a rented home and the fields of each property kind (owner queue Q100): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_PROPERTY_RENT: WhatsNewEntry[] = [
  {
    id: 'propertyRent',
    date: '2026-11-29',
    points: [
      { key: 'toggle', route: 'wallet' },
      { key: 'other', route: 'wallet' },
      { key: 'payment', route: 'wallet' },
    ],
  },
]
