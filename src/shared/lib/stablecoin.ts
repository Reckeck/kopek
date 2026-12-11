const STABLECOINS = new Set(['USDT', 'USDC', 'DAI', 'FDUSD', 'TUSD', 'USDE', 'PYUSD', 'BUSD', 'USDP', 'GUSD', 'EURC'])

/** A coin pegged to a currency: it is counted like money, to cents. */
export const isStablecoin = (asset: Pick<AssetRef, 'symbol'>): boolean => STABLECOINS.has(asset.symbol.toUpperCase())
