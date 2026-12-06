/** `What's new` of the dialog features the boards show (owner queue Q58): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_Q58: WhatsNewEntry[] = [
  {
    id: 'dialogsQ58',
    date: '2026-11-29',
    points: [
      { key: 'autolock', route: 'settings' },
      { key: 'goalBack', route: 'money' },
      { key: 'accounts', route: 'money-operations' },
      { key: 'remindMe', route: 'contacts' },
      { key: 'stopAsking', route: 'automations-journal' },
      { key: 'vaultDelete' },
      { key: 'reconcile', route: 'money-wealth' },
    ],
  },
]
