/** `What's new` of «Люди» and «Контакты» (mockup page 08): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CONTACTS: WhatsNewEntry[] = [
  // «Люди» in one column (owner 27.11, Q34).
  {
    id: 'peopleOne',
    date: '2026-11-27',
    points: [
      { key: 'summary', route: 'contacts' },
      { key: 'actions', route: 'contacts' },
      { key: 'panel', route: 'contacts' },
      { key: 'sections', route: 'contacts' },
    ],
  },
  {
    id: 'typedContacts',
    date: '2026-11-27',
    points: [
      { key: 'company', route: 'contacts-list' },
      { key: 'columns', route: 'contacts-list' },
      { key: 'groups', route: 'contacts-list' },
      { key: 'history', route: 'contacts-list' },
      { key: 'kinds', route: 'contacts-list' },
    ],
  },
  {
    id: 'contactsList',
    date: '2026-11-27',
    points: [
      { key: 'list', route: 'contacts-list' },
      { key: 'create', route: 'contacts-list' },
    ],
  },
  {
    id: 'events',
    date: '2026-11-27',
    points: [
      { key: 'create', route: 'contacts' },
      { key: 'event', route: 'money-together' },
      { key: 'summary', route: 'money-together' },
    ],
  },
  {
    id: 'people',
    date: '2026-11-27',
    points: [
      { key: 'balances', route: 'contacts' },
      { key: 'person', route: 'contacts' },
      { key: 'debts', route: 'people-debts' },
      { key: 'contacts', route: 'contacts-list' },
      { key: 'debt', route: 'contacts' },
      { key: 'editor', route: 'contacts-list' },
    ],
  },
]
