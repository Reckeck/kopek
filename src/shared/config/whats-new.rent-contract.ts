/** `What's new`, utilities-redesign U4/U5: a rent's contract (term, pages, reminder) and its company. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_RENT_CONTRACT: WhatsNewEntry[] = [
  {
    id: 'rentNewPages',
    date: '2026-12-16',
    points: [{ key: 'form', route: 'money-wealth' }],
  },
  {
    // Owner 07.12: a deposit already paid, the rent a month in the header, the home and its rent made together.
    id: 'rentDeposit',
    date: '2026-12-07',
    points: [
      { key: 'settled', route: 'money-wealth' },
      { key: 'header', route: 'wallet' },
      { key: 'atomic', route: 'money-wealth' },
    ],
  },
  {
    // Owner 07.12: property — the price with its currency, per-row editors, valuations in their own card.
    id: 'propertyFacts',
    date: '2026-12-07',
    points: [
      { key: 'form', route: 'money-wealth' },
      { key: 'rows', route: 'wallet' },
      { key: 'valuations', route: 'wallet' },
      { key: 'car', route: 'wallet' },
    ],
  },
  {
    // Owner 07.12: the rent is entered once — one form at creation, one card, one dialog.
    id: 'rentOnce',
    date: '2026-12-07',
    points: [
      { key: 'form', route: 'money-wealth' },
      { key: 'card', route: 'wallet' },
      { key: 'dialog', route: 'wallet' },
    ],
  },
  {
    id: 'rentContract',
    date: '2026-12-05',
    points: [
      { key: 'contract', route: 'money-wealth' },
      { key: 'company', route: 'money-wealth' },
    ],
  },
]
