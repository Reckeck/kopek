/** `What's new` of the period in the operations list (spec redesign-b, T81): the row chip and «За период». */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OPERATIONS_PERIOD: WhatsNewEntry[] = [
  {
    id: 'operationsPeriod',
    date: '2026-12-01',
    points: [
      { key: 'row', route: 'money-operations' },
      { key: 'filter', route: 'money-operations' },
    ],
  },
]
