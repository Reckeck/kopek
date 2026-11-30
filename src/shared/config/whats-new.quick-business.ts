/** `What's new` of the business fields in quick add (spec redesign-b v3.5, ADR 07, T129). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_QUICK_BUSINESS: WhatsNewEntry[] = [
  { id: 'quickBusiness', date: '2026-12-01', points: [{ key: 'quick', route: 'dashboard' }] },
]
