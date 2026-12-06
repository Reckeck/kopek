/** `What's new`: «План месяца» as a wide draft dialog with the balance projection (budget rework, W4). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_MONTH_PLAN: WhatsNewEntry[] = [
  {
    id: 'monthPlan',
    date: '2026-12-07',
    points: [
      { key: 'dialog', route: 'money' },
      { key: 'draft', route: 'money' },
    ],
  },
]
