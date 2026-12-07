/** `What's new` of accounts-rework W6: a loan entered with its debt and terms, «Условия» of a loan, a bonus programme. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_LOAN_BONUS: WhatsNewEntry[] = [
  {
    id: 'loanBonus',
    date: '2026-12-07',
    points: [
      { key: 'loan', route: 'money-wealth' },
      { key: 'terms', route: 'wallet' },
      { key: 'bonus', route: 'money-wealth' },
    ],
  },
]
