/** `What's new` of the reading switch «По периоду / По дате денег» (spec redesign-b B12, T83). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_REPORT_BASIS: WhatsNewEntry[] = [
  {
    id: 'reportBasis',
    date: '2026-12-01',
    points: [{ key: 'switch', route: 'money' }],
  },
]
