/** `What's new` of business accounts (spec redesign-b v3.5, ADR 07, v35-q1, T128). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BUSINESS_ACCOUNT: WhatsNewEntry[] = [
  { id: 'businessAccount', date: '2026-12-01', points: [{ key: 'mark', route: 'wallet' }] },
]
