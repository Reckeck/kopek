/** `What's new`: «Скоро» took the place of «Счета и напоминания» and «Запланировано»; «Уведомления» is a page (soon-notices). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_SOON_NOTICES: WhatsNewEntry[] = [
  {
    id: 'soonNotices',
    date: '2026-12-19',
    points: [
      { key: 'upcoming', route: 'money-upcoming' },
      { key: 'notifications', route: 'notifications' },
    ],
  },
]
