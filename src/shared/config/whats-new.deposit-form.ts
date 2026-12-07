/** `What's new` of accounts-rework W5: a deposit's own form under a bank, «Перенести в банк», the card form. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_DEPOSIT_FORM: WhatsNewEntry[] = [
  {
    // Owner 07.12: a deposit's own form, «Перенести в банк», the card form without the switch.
    id: 'depositForm',
    date: '2026-12-07',
    points: [
      { key: 'form', route: 'money-wealth' },
      { key: 'move', route: 'wallet' },
      { key: 'card', route: 'money-wealth' },
    ],
  },
]
