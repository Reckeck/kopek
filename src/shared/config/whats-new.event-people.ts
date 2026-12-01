/** `What's new` of the people and shares of an open event: add, remove, guest to contact, totals by hand (T38). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_EVENT_PEOPLE: WhatsNewEntry[] = [
  {
    id: 'eventPeople',
    date: '2026-12-02',
    points: [
      { key: 'people', route: 'money-together-event' },
      { key: 'totals', route: 'money-together-event' },
    ],
  },
]
