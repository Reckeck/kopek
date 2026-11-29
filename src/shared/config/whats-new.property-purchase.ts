/** `What's new` of a property's purchase as an operation (owner queue Q94): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_PROPERTY_PURCHASE: WhatsNewEntry[] = [
  {
    id: 'propertyPurchase',
    date: '2026-11-29',
    points: [
      { key: 'create', route: 'wallet' },
      { key: 'card', route: 'wallet' },
    ],
  },
]
