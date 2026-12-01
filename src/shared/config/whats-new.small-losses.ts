/** `What's new` of the small features restored after the old screens went (T72): the external copy and the quick-add key. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_SMALL_LOSSES: WhatsNewEntry[] = [
  {
    id: 'small-losses',
    date: '2026-12-02',
    points: [
      { key: 'externalCopy', route: 'settings:backups' },
      { key: 'quickAdd', route: 'settings:device' },
      { key: 'reminderSeries', route: 'automations' },
      { key: 'turnover', route: 'people-contact' },
      { key: 'archive', route: 'people-contact' },
      { key: 'loyalty', route: 'wallet' },
      { key: 'assetClass', route: 'wallet' },
    ],
  },
]
