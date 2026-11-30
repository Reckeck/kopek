/** `What's new` of «Налоги и отчётность» in Settings (spec redesign-b v3.5, ADR 07, T126). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_TAX_SETTINGS: WhatsNewEntry[] = [
  { id: 'taxSettings', date: '2026-12-01', points: [{ key: 'setup', route: 'settings' }] },
]
