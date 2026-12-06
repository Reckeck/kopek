/** `What's new`, receipt-tax-cashback M1: «По чеку» of an expense. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_RECEIPT_AMOUNT: WhatsNewEntry[] = [
  {
    id: 'receiptAmount',
    date: '2026-12-02',
    points: [
      { key: 'field', route: 'dashboard' },
      { key: 'card', route: 'money-operations' },
    ],
  },
]
