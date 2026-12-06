/** `What's new`, receipt-tax-cashback M4: the tax withheld from an income, gross beside net. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_WITHHELD_TAX: WhatsNewEntry[] = [
  {
    id: 'withheldTax',
    date: '2026-12-02',
    points: [
      { key: 'field', route: 'dashboard' },
      { key: 'report', route: 'money-operations' },
    ],
  },
]
