/** `What's new`, android-bg-notify: notices on Android with the app closed, and how notices arrive. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ANDROID_BG_NOTIFY: WhatsNewEntry[] = [
  {
    id: 'android-bg-notify',
    date: '2026-12-25',
    points: [{ key: 'closed' }, { key: 'delivery', route: 'notifications' }],
  },
]
