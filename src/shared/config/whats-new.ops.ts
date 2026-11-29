/** `What's new` of the operations list of 27.11 (moved out of `whats-new.ts` to keep it under the size limit). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OPS: WhatsNewEntry[] = [
  {
    id: 'opsMore',
    date: '2026-11-27',
    points: [
      { key: 'chart', route: 'transactions' },
      { key: 'parts', route: 'transactions' },
      { key: 'chain', route: 'transactions' },
      { key: 'day', route: 'transactions-calendar' },
      { key: 'planned', route: 'transactions-calendar' },
    ],
  },
  {
    id: 'opsPick',
    date: '2026-11-27',
    points: [
      { key: 'pick', route: 'transactions' },
      { key: 'menu', route: 'transactions' },
      { key: 'result', route: 'transactions' },
      { key: 'export', route: 'transactions' },
      { key: 'sortOut', route: 'dashboard' },
    ],
  },
]
