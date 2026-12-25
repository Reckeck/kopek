/** `What's new`, crypto-risks: the rules that flag a loan, a pool, a stablecoin, an address or a share that is a risk. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CRYPTO_RISKS: WhatsNewEntry[] = [
  {
    id: 'cryptoRisks',
    date: '2026-12-25',
    points: [
      { key: 'lending', route: 'crypto-positions' },
      { key: 'pools', route: 'crypto-positions' },
      { key: 'stables', route: 'crypto-positions' },
      { key: 'addresses', route: 'crypto-positions' },
      { key: 'concentration', route: 'crypto-positions' },
    ],
  },
]
