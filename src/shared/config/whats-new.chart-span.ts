/** `What's new` of the spans on time charts (drag a span, «Период…», «Операции за период»): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CHART_SPAN: WhatsNewEntry[] = [
  {
    id: 'chartSpan',
    date: '2026-11-27',
    points: [
      { key: 'drag', route: 'money-wealth' },
      { key: 'operations', route: 'money-wealth' },
      { key: 'period', route: 'wallet-history' },
    ],
  },
]
