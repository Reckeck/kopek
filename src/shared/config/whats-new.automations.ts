/** `What's new` of the regular payments (page 11 of the mockup): its own file, so the redesign's screens do not share lines. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_AUTOMATIONS: WhatsNewEntry[] = [
  {
    // Q84: journal rows lead to the operation or the question; skipped and cancelled runs stay with their reason.
    id: 'journalLinks',
    date: '2026-11-29',
    points: [
      { key: 'open', route: 'automations-journal' },
      { key: 'skipped', route: 'automations-journal' },
    ],
  },
  {
    // Fewer nested pages (owner, 27–28.11; Q33): the sub-pages became views, sections and panels of their pages.
    id: 'fewerPages',
    date: '2026-11-28',
    points: [
      { key: 'regular', route: 'money-regular' },
      { key: 'rules', route: 'automations' },
      { key: 'people', route: 'contacts' },
      { key: 'settings', route: 'settings' },
      { key: 'capital', route: 'money-wealth' },
    ],
  },
  {
    id: 'regularScreen',
    date: '2026-11-27',
    points: [
      { key: 'screen', route: 'money-regular' },
      { key: 'utilities', route: 'money-utilities' },
      { key: 'calendar', route: 'money-payments-calendar' },
    ],
  },
]
