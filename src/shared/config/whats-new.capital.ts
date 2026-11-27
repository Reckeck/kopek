/** `What's new` of the Capital section («Капитал» 441287 / 441799, «Крипто» 441535, DeFi 441684, the accounts): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CAPITAL: WhatsNewEntry[] = [
  {
    id: 'portfolio',
    date: '2026-11-27',
    points: [
      { key: 'capital', route: 'money-wealth' },
      { key: 'crypto', route: 'capital-crypto' },
      { key: 'defi', route: 'crypto-positions' },
    ],
  },
  {
    id: 'accounts',
    date: '2026-11-27',
    points: [
      { key: 'page', route: 'wallet' },
      { key: 'history', route: 'wallet-history' },
      { key: 'statement', route: 'wallet-statement' },
    ],
  },
]
