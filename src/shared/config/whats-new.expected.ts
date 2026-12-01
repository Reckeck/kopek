/** `What's new` of planned and in-transit money in quick add and its list (spec redesign-b v3.4, T108, T109). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_EXPECTED: WhatsNewEntry[] = [
  { id: 'quickExpected', date: '2026-12-01', points: [{ key: 'quick', route: 'dashboard' }] },
  { id: 'planned', date: '2026-12-01', points: [{ key: 'list', route: 'planned' }] },
]
