/** `What's new`, purchase-items W1: «Что купили» of an expense, price tags in the shop's currency. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_PURCHASE_ITEMS: WhatsNewEntry[] = [
  {
    id: 'purchaseItems',
    date: '2026-12-12',
    points: [
      { key: 'chip', route: 'dashboard' },
      { key: 'card', route: 'money-operations' },
    ],
  },
]
