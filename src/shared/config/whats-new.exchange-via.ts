/** `What's new`, owner queue 29.11: «Через кого» of an exchange (Q80) and its own rate, the market one by default (Q81). */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_EXCHANGE_VIA: WhatsNewEntry[] = [
  {
    id: 'exchangeThrough',
    date: '2026-11-29',
    points: [
      { key: 'via', route: 'dashboard' },
      { key: 'rate', route: 'dashboard' },
      { key: 'card', route: 'money-operations' },
    ],
  },
]
