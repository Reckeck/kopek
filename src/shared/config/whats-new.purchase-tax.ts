/** `What's new`, receipt-tax-cashback M3: the taxes of a purchase receipt and the «Налоги» report. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_PURCHASE_TAX: WhatsNewEntry[] = [
  {
    id: 'purchaseTax',
    date: '2026-12-02',
    points: [
      { key: 'field', route: 'dashboard' },
      { key: 'report', route: 'money-operations' },
    ],
  },
]
