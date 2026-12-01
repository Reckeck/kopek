/** A fiat currency as the backend's `AssetRef` (codes upper-case, like Rust's `AssetRef::fiat`). */
export function fiatRef(code: string): AssetRef {
  const symbol = code.trim().toUpperCase()
  return { symbol, name: symbol, coingecko_id: null, chain: 'fiat', contract: null, quote: symbol }
}

/** A bare ticker with no network: matches the same ticker on any chain (pair sides). */
export function tickerRef(raw: string): AssetRef {
  const symbol = raw.trim().toUpperCase()
  return { symbol, name: symbol, coingecko_id: null, chain: null, contract: null, quote: symbol }
}

/**
 * How an asset key names a network: by its label, as Rust's `asset_key_chain` (`Chain::label`) writes it into the
 * vault. A `Record` over `Chain`, so a new network fails the typecheck until it has one.
 */
export const ASSET_KEY_CHAIN: Record<Chain, string> = {
  bitcoin: 'Bitcoin',
  ethereum: 'Ethereum',
  bsc: 'BNB Smart Chain',
  solana: 'Solana',
  polygon: 'Polygon',
  arbitrum: 'Arbitrum',
  optimism: 'Optimism',
  avalanche: 'Avalanche',
  base: 'Base',
  tron: 'Tron',
  litecoin: 'Litecoin',
  dogecoin: 'Dogecoin',
  cardano: 'Cardano',
  xrp: 'XRP Ledger',
  polkadot: 'Polkadot',
  cosmos: 'Cosmos',
  near: 'NEAR',
  ton: 'TON',
  algorand: 'Algorand',
  fiat: 'fiat',
}

/** The network a key names: its label, or its code in a key written before 2026-12-01 (`token:bsc:…`). */
export function chainOfKey(part: string): Chain | null {
  const chains = Object.keys(ASSET_KEY_CHAIN) as Chain[]
  return chains.find((chain) => ASSET_KEY_CHAIN[chain] === part) ?? chains.find((chain) => chain === part) ?? null
}

/**
 * The same identity as Rust's `AssetRef::key()`: what the ledger sums a
 * balance by. Two refs with one key are one asset; a ticker with a CoinGecko
 * id and the same ticker without one are two (as the backend sees them).
 * A token names its network by the label (`token:BNB Smart Chain:USDT:0x…`), like the keys stored in the vault.
 */
export function assetKey(asset: AssetRef): string {
  if (asset.contract?.startsWith('perp:')) return `${asset.contract}:${asset.symbol}`
  if (asset.chain && asset.contract) return `token:${ASSET_KEY_CHAIN[asset.chain]}:${asset.symbol}:${asset.contract}`
  if (asset.coingecko_id) return `coin:${asset.coingecko_id}`
  return `${asset.chain === 'fiat' ? 'fiat' : 'asset'}:${asset.symbol}`
}

/** What the operations search matches an asset by: its ticker, from an `assetKey` (`token:Ethereum:USDT:0x…` → `USDT`). */
export function assetSearchText(key: string): string {
  const parts = key.split(':')
  if (parts[0] === 'token') return parts[2] ?? key
  if (parts[0] === 'perp') return parts.at(-1) ?? key
  return parts.slice(1).join(':') || key
}
