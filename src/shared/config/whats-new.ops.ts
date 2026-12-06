/** `What's new` of the operations list of 27.11 (moved out of `whats-new.ts` to keep it under the size limit). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OPS: WhatsNewEntry[] = [
  {
    id: 'opsMore',
    date: '2026-11-27',
    points: [
      { key: 'chart', route: 'money-operations' },
      { key: 'parts', route: 'money-operations' },
      { key: 'chain', route: 'money-operations' },
      { key: 'day', route: 'transactions-calendar' },
      { key: 'planned', route: 'transactions-calendar' },
    ],
  },
  {
    id: 'opsPick',
    date: '2026-11-27',
    points: [
      { key: 'pick', route: 'money-operations' },
      { key: 'menu', route: 'money-operations' },
      { key: 'result', route: 'money-operations' },
      { key: 'export', route: 'money-operations' },
      { key: 'sortOut', route: 'dashboard' },
    ],
  },
]
