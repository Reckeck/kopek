/** `What's new`: «Бюджет» is «Месяц» and «Итоги», a payment is edited in «Обязательные», «Счета и напоминания» is a page (budget v2). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BUDGET_V2: WhatsNewEntry[] = [
  {
    id: 'budgetV2',
    date: '2026-12-19',
    points: [
      { key: 'tabs', route: 'money-review' },
      { key: 'payment', route: 'money' },
      { key: 'bills', route: 'money-upcoming' },
      { key: 'optional', route: 'money' },
    ],
  },
  {
    id: 'optionalBars',
    date: '2026-12-26',
    points: [
      { key: 'bars', route: 'money' },
      { key: 'firstTime', route: 'money' },
    ],
  },
]
