/**
 * `What's new` of quick add, owner queue 29.11: «Сохранить и связать» (Ctrl Alt Enter, Q78) and a transfer to or from a
 * person or a company picked right in «Откуда» / «Куда» (Q77), and the same «Куда» in a rule with its steady panel (Q87).
 */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_TRANSFER_CONTACT: WhatsNewEntry[] = [
  {
    id: 'quickLink',
    date: '2026-11-29',
    points: [
      { key: 'keys', route: 'dashboard' },
      { key: 'chain', route: 'money-operations' },
      { key: 'touch', route: 'dashboard' },
    ],
  },
  {
    id: 'transferContact',
    date: '2026-11-29',
    points: [
      { key: 'pick', route: 'dashboard' },
      { key: 'create', route: 'dashboard' },
      { key: 'debt', route: 'dashboard' },
    ],
  },
  {
    id: 'rulePanel',
    date: '2026-11-29',
    points: [
      { key: 'contact', route: 'automations' },
      { key: 'steady', route: 'automations' },
    ],
  },
]
