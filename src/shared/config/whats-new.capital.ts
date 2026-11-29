/** `What's new` of the Capital section («Капитал» 441287 / 441799, «Крипто» 441535, DeFi 441684, the accounts): its own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_CAPITAL: WhatsNewEntry[] = [
  {
    // «Капитал» on one page (owner, 27.11; Q37): classes instead of the accounts card and `/stores`, «Требует внимания».
    id: 'capitalOne',
    date: '2026-11-27',
    points: [
      { key: 'classes', route: 'money-wealth' },
      { key: 'attention', route: 'money-wealth' },
      { key: 'change', route: 'money-wealth' },
    ],
  },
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
