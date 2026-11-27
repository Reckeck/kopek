/** `What's new` of the regular payments (page 11 of the mockup): its own file, so the redesign's screens do not share lines. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_AUTOMATIONS: WhatsNewEntry[] = [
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
