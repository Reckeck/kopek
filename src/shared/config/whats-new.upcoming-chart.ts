/** `What's new`: «Скоро» shows «Останется» and a chart of the next 30 days by day. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_UPCOMING_CHART: WhatsNewEntry[] = [
  {
    id: 'upcomingChart',
    date: '2026-12-26',
    points: [{ key: 'chart', route: 'money-upcoming' }],
  },
]
