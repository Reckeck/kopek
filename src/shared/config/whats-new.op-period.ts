/** `What's new` of «За что», the period of an operation in quick add (spec redesign-b v3.1, T79). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OP_PERIOD: WhatsNewEntry[] = [
  {
    id: 'opPeriod',
    date: '2026-12-01',
    points: [
      { key: 'chip', route: 'dashboard' },
      { key: 'picker', route: 'dashboard' },
      { key: 'rule', route: 'dashboard' },
    ],
  },
]
