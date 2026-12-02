/** `What's new` of «Налоги» in the Budget (spec redesign-b v3.5, v35-q11, T130). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_TAX_BOARD: WhatsNewEntry[] = [
  {
    id: 'taxBoard',
    date: '2026-12-01',
    points: [
      { key: 'board', route: 'money-taxes' },
      { key: 'export', route: 'money-tax-export' },
    ],
  },
  { id: 'taxPrecise', date: '2026-12-02', points: [{ key: 'rules', route: 'money-taxes' }] },
  { id: 'taxWave2', date: '2026-12-02', points: [{ key: 'rules', route: 'money-taxes' }] },
]
