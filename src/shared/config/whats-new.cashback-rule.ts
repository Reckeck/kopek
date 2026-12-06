/** `What's new`, receipt-tax-cashback M2: the cashback rule of a card and the cashback linked to its purchase. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CASHBACK_RULE: WhatsNewEntry[] = [
  {
    id: 'cashbackRule',
    date: '2026-12-02',
    points: [
      { key: 'rule', route: 'dashboard' },
      { key: 'card', route: 'money-operations' },
    ],
  },
]
