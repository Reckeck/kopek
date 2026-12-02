/** `What's new`: crypto and deposit interest are taxed by the 13 %/15 % scale (п.1.1 ст.224); a sale without a purchase is taxed in full. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CRYPTO_SCALE: WhatsNewEntry[] = [
  {
    id: 'cryptoScale',
    date: '2026-12-03',
    points: [{ key: 'scale', route: 'money-tax-personal' }],
  },
]
