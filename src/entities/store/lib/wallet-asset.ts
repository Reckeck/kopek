import { fiatRef } from '@/shared/lib/asset-ref'

/** The asset a wallet is locked to (a card, a pocket, a deposit), or null when it takes any. */
export function boundAsset(binding: Binding | undefined): AssetRef | null {
  return binding && typeof binding === 'object' && 'asset' in binding ? binding.asset : null
}

/**
 * The wallet's own asset, the default of the amount: its binding, else its largest position (what it holds now wins),
 * else the currency it is kept in (`Store.currency`, Q72: a bank made in baht with nothing on it yet), else the base
 * currency (an empty bank or cash wallet). Null while the base currency is not known.
 */
export function walletOwnAsset(
  overview: Pick<StoreOverview, 'store' | 'positions'> | undefined,
  baseCurrency: string | null,
): AssetRef | null {
  const bound = boundAsset(overview?.store.binding)
  if (bound) return bound
  const held =
    overview?.positions.find((position) => Number(position.quantity) !== 0)?.asset ?? overview?.positions[0]?.asset
  if (held) return held
  const kept = overview?.store.currency?.trim()
  if (kept) return fiatRef(kept)
  return baseCurrency ? fiatRef(baseCurrency) : null
}
