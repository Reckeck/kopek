/** `What's new`: the notification list in the profile menu and the autostart switch, back after the redesign: its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_NOTIFICATIONS_UI: WhatsNewEntry[] = [
  {
    id: 'notificationsList',
    date: '2026-12-01',
    points: [
      { key: 'list', route: 'dashboard' },
      { key: 'autostart', route: 'settings-device' },
    ],
  },
]
