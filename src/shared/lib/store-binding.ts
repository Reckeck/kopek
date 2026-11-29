/**
 * The currency a sub-account is bound to (`Binding::Asset` of a fiat): a cash pocket, a card, a deposit. `null` for a
 * wallet itself, a market account or a coin.
 */
export function boundCurrency(store: Pick<Store, 'binding'>): string | null {
  const binding = store.binding
  if (!binding || typeof binding !== 'object' || !('asset' in binding)) return null
  return binding.asset.chain === 'fiat' ? binding.asset.symbol.toUpperCase() : null
}

/** The tickers of assets, once each, in their order («RUB · USD» under the cash wallet, which holds only fiat). */
export function assetCodes(assets: AssetRef[]): string[] {
  return [...new Set(assets.map((asset) => asset.symbol.toUpperCase()))]
}
