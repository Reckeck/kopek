/** `What's new`: «Месяц» as one flow of money, the pace and «Куда делись» pages gone (budget rework, W3). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_MONTH_FLOW: WhatsNewEntry[] = [
  {
    id: 'basisMoved',
    date: '2026-12-07',
    points: [
      { key: 'link', route: 'money' },
      { key: 'flash', route: 'money' },
      { key: 'reports', route: 'money-reports' },
    ],
  },
  {
    id: 'basisNote',
    date: '2026-12-07',
    points: [
      { key: 'bar', route: 'money' },
      { key: 'note', route: 'money' },
    ],
  },
  {
    id: 'monthFlow',
    date: '2026-12-07',
    points: [
      { key: 'flow', route: 'money' },
      { key: 'panel', route: 'money' },
      { key: 'removed', route: 'money' },
      { key: 'mandatory', route: 'money-regular' },
    ],
  },
]
