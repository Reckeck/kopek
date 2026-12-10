/** `What's new`, card-fx D2: a payment entered by its price in another currency. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_FOREIGN_PAYMENT: WhatsNewEntry[] = [
  {
    id: 'foreignPayment',
    date: '2026-12-11',
    points: [
      { key: 'price', route: 'dashboard' },
      { key: 'charged', route: 'dashboard' },
      { key: 'settings', route: 'dashboard' },
      { key: 'card', route: 'money-operations' },
      { key: 'report', route: 'transactions-conversion' },
    ],
  },
]
