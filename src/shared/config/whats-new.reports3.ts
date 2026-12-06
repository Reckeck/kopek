/** `What's new`: «Отчёты» — three reports, each answering a question (budget rework, W6). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_REPORTS3: WhatsNewEntry[] = [
  {
    id: 'reports3',
    date: '2026-12-07',
    points: [
      { key: 'flow', route: 'money-reports' },
      { key: 'categories', route: 'money-reports' },
    ],
  },
]
