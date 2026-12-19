/** `What's new`, budget rework Q7: «По валютам» on the month page. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_MONEY_BY_CURRENCY: WhatsNewEntry[] = [
  {
    id: 'moneyByCurrency',
    date: '2026-12-19',
    points: [
      { key: 'list', route: 'money' },
      { key: 'panel', route: 'money' },
    ],
  },
]
