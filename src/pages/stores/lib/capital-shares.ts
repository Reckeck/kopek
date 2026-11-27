import type { AccountGroupKey } from '@/entities/store'
import { assetKey } from '@/shared/lib/asset-ref'

import type { AccountGroup } from './group-accounts'

/** One part of Chart/Allocation strip (boards 441287, 441799): a group of accounts and its share of what is owned. */
export interface CapitalShare {
  key: AccountGroupKey
  total: number
  /** Percent of the positive groups together. */
  pct: number
}

/** The strip's order: the biggest first, as drawn (Имущество, Крипто, Накопления, Повседневные). */
export function capitalShares(groups: readonly AccountGroup[]): CapitalShare[] {
  const owned = groups.filter((group) => group.total > 0)
  const sum = owned.reduce((total, group) => total + group.total, 0)
  if (sum <= 0) return []
  return owned
    .map((group) => ({ key: group.key, total: group.total, pct: (group.total / sum) * 100 }))
    .sort((left, right) => right.total - left.total)
}

/** One coin of «Крипто › Активы» (board 441535): all of it across the crypto accounts, and where most of it sits. */
export interface CryptoAsset {
  key: string
  asset: AssetRef
  quantity: number
  value: number
  /** The account holding the biggest part of it. */
  place: string
}

/** The coins of the crypto accounts, biggest value first; the same coin on two accounts is one row. Cash and futures contracts are not coins. */
export function cryptoAssets(roots: readonly StoreTreeNode[]): CryptoAsset[] {
  const byKey = new Map<string, CryptoAsset & { placeValue: number }>()
  for (const root of roots) {
    for (const balance of root.balances) {
      if (balance.asset.chain === 'fiat' || balance.asset.contract?.startsWith('perp:')) continue
      const key = assetKey(balance.asset)
      const value = Number(balance.value_base)
      const entry = byKey.get(key)
      if (!entry) {
        byKey.set(key, {
          key,
          asset: balance.asset,
          quantity: Number(balance.quantity),
          value,
          place: root.store.name,
          placeValue: value,
        })
        continue
      }
      entry.quantity += Number(balance.quantity)
      entry.value += value
      if (value > entry.placeValue) Object.assign(entry, { place: root.store.name, placeValue: value })
    }
  }
  return [...byKey.values()]
    .filter((entry) => entry.quantity !== 0)
    .sort((left, right) => right.value - left.value)
    .map(({ placeValue: _placeValue, ...entry }) => entry)
}

/** Coins pegged to a currency: the row says «стейблкоин» instead of a price move. */
const STABLECOINS = new Set(['USDT', 'USDC', 'DAI', 'FDUSD', 'TUSD', 'USDE', 'PYUSD', 'BUSD', 'USDP', 'GUSD', 'EURC'])

export const isStablecoin = (asset: Pick<AssetRef, 'symbol'>): boolean => STABLECOINS.has(asset.symbol.toUpperCase())
