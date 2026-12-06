/** `What's new`: «Копилки» — goals, envelopes and the fund as one list, several currencies, the put-aside rule (budget rework, W5). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_POTS: WhatsNewEntry[] = [
  {
    id: 'pots',
    date: '2026-12-07',
    points: [
      { key: 'list', route: 'money' },
      { key: 'currencies', route: 'money' },
      { key: 'rule', route: 'money' },
      { key: 'fundGoal', route: 'money' },
    ],
  },
]
