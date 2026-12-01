/** `What's new` of «За что», the period of an operation in quick add (spec redesign-b v3.1, T79) and its spread over months (T80). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_OP_PERIOD: WhatsNewEntry[] = [
  // Owner 28.11: «Напомнить через неделю» in a debt row's menu.
  { id: 'debtRemindWeek', date: '2026-12-01', points: [{ key: 'menu', route: 'contacts' }] },
  // T89: «Куда раскладывать» of a regular income (B10, B11, B14).
  { id: 'regularDistribution', date: '2026-12-01', points: [{ key: 'rule', route: 'automations' }] },
  // T86, T87: «Разложить по счетам» of a new income, «Пришло частями» / «Раскладываю сам» (B9, B10, B14).
  {
    id: 'quickSplit',
    date: '2026-12-01',
    points: [
      { key: 'sheet', route: 'dashboard' },
      { key: 'ask', route: 'dashboard' },
    ],
  },
  // T85: operation templates in quick add (B13, B14).
  {
    id: 'opTemplates',
    date: '2026-12-01',
    points: [
      { key: 'chips', route: 'dashboard' },
      { key: 'manage', route: 'dashboard' },
    ],
  },
  // T80: «Разнести по месяцам» of a period over several months (B6).
  {
    id: 'opSpread',
    date: '2026-12-01',
    points: [{ key: 'sheet', route: 'dashboard' }],
  },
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
