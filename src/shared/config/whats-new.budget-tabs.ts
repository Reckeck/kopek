/** `What's new`: «Операции» as a tab of «Бюджет», «Регулярные» renamed «Платежи» (budget rework, W2). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BUDGET_TABS: WhatsNewEntry[] = [
  {
    id: 'budgetTabs',
    date: '2026-12-06',
    points: [
      { key: 'tabs', route: 'money-operations' },
      { key: 'payments', route: 'money-regular' },
      { key: 'month', route: 'money' },
    ],
  },
]
