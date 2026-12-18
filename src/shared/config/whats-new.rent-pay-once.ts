/** `What's new`: a rented home pays its rent from one row of the month block, the bill from one button. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_RENT_PAY_ONCE: WhatsNewEntry[] = [
  {
    id: 'rentPayOnce',
    date: '2026-12-18',
    points: [{ key: 'row', route: 'money-wealth' }],
  },
]
