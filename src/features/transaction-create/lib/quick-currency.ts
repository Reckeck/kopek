import { fiatRef } from '@/shared/lib/asset-ref'
import { isFiatCode } from '@/shared/lib/format'

/** The asset a wallet is locked to (a card, a pocket, a deposit), or null when it takes any. */
export function boundAsset(binding: Binding | undefined): AssetRef | null {
  return binding && typeof binding === 'object' && 'asset' in binding ? binding.asset : null
}

/**
 * Whether the amount's currency is chosen on this wallet (Q3, Q71): cash and bank hold any fiat (the core's V3), unless
 * the wallet is bound to one asset — a bound card or pocket admits only its own (`binding.admits`).
 */
export function picksCurrency(store: Pick<Store, 'kind' | 'binding'> | undefined): boolean {
  if (!store || (store.kind !== 'cash' && store.kind !== 'bank')) return false
  return boundAsset(store.binding) === null
}

/**
 * Whether a wallet may receive this currency (the core's binding and V3 rules): a bound wallet only its own asset, cash
 * and bank only fiat, the rest anything. A blank code admits every wallet.
 */
export function admitsCurrency(store: Pick<Store, 'kind' | 'binding'>, code: string): boolean {
  if (!code) return true
  const bound = boundAsset(store.binding)
  if (bound) return bound.symbol.toUpperCase() === code.toUpperCase()
  if (store.kind === 'cash' || store.kind === 'bank') return isFiatCode(code)
  return true
}

/** The currencies a wallet holds now, the biggest (in the base currency) first; emptied ones drop out. */
export function heldCurrencies(
  positions: readonly Pick<StorePosition, 'asset' | 'quantity' | 'value_base'>[],
): string[] {
  const byCode = new Map<string, number>()
  for (const position of positions) {
    if (Number(position.quantity) === 0) continue
    const code = position.asset.symbol.toUpperCase()
    byCode.set(code, (byCode.get(code) ?? 0) + Number(position.value_base))
  }
  return [...byCode].sort((left, right) => right[1] - left[1]).map(([code]) => code)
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

/** The chips of the amount's currency: the wallet's own first, then what else it holds, each once. */
export function currencyChips(own: string | undefined, held: readonly string[]): string[] {
  return [...new Set([...(own ? [own.toUpperCase()] : []), ...held])]
}
