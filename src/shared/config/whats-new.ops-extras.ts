/** `What's new` of the features restored after the old screens went (T72): files of an operation, «Запустить сейчас», utility expense. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OPS_EXTRAS: WhatsNewEntry[] = [
  {
    id: 'ops-extras',
    date: '2026-12-02',
    points: [
      { key: 'files', route: 'money-operations' },
      { key: 'runNow', route: 'automations' },
      { key: 'utility', route: 'money-utilities' },
    ],
  },
]
