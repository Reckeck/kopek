/** `What's new` of the asset and DeFi position screens (boards 383072, 383915, 384058): their own file. */
import type { WhatsNewEntry } from './whats-new.types'

export const WHATS_NEW_ASSET_SCREEN: WhatsNewEntry[] = [
  {
    id: 'assetScreen',
    date: '2026-11-27',
    points: [
      { key: 'asset', route: 'capital-crypto' },
      { key: 'position', route: 'crypto-positions' },
      { key: 'overview', route: 'crypto-positions' },
    ],
  },
]
