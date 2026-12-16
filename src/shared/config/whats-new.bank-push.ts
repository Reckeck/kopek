/** `What's new`, spec bank-push: bank notifications on an Android phone become operations after a confirm. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_BANK_PUSH: WhatsNewEntry[] = [
  {
    id: 'bankPush',
    date: '2026-12-16',
    points: [
      { key: 'inbox', route: 'money-operations' },
      { key: 'access', route: 'settings-bank-push' },
      { key: 'cards', route: 'settings-bank-push' },
      { key: 'recorded', route: 'money-operations' },
      { key: 'notice', route: 'settings-bank-push' },
    ],
  },
]
