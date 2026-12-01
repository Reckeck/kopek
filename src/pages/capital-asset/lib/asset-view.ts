import { assetKey, chainOfKey } from '@/shared/lib/asset-ref'

import type { AssetPoint } from './asset-chart'

/**
 * The asset screen's reading of `get_asset_holdings` (boards 383072, 1017793): the totals over every account, what
 * went in and the average buy, and the buys and sells to mark on the chart.
 */

/** An asset ref from its key, when nothing held or watched carries the full one: `asset:BTC`, `token:Ethereum:USDT:0x…`. */
export function assetFromKey(key: string): AssetRef {
  const parts = key.split(':')
  const plain = (symbol: string, chain: Chain | null = null, contract: string | null = null): AssetRef => ({
    symbol,
    name: symbol,
    coingecko_id: null,
    chain,
    contract,
    quote: symbol,
  })
  if (parts[0] === 'token' && parts.length >= 4) return plain(parts[2], chainOfKey(parts[1]), parts.slice(3).join(':'))
  if (parts[0] === 'coin') return { ...plain((parts[1] ?? key).toUpperCase()), coingecko_id: parts[1] ?? null }
  if (parts[0] === 'fiat') return plain(parts[1] ?? key, 'fiat')
  return plain(parts.slice(1).join(':') || key)
}

/** The full ref of `key` from what the accounts hold, else what an alert watches, else the key itself. */
export function findAsset(key: string, held: readonly AssetRef[], watched: readonly AssetRef[]): AssetRef {
  return (
    held.find((asset) => assetKey(asset) === key) ??
    watched.find((asset) => assetKey(asset) === key) ??
    assetFromKey(key)
  )
}

export interface AssetTotals {
  quantity: number
  value: number
  /** What the amount held cost: `null` while any account does not know its buy price. */
  invested: number | null
  averageBuy: number | null
  unrealized: number | null
}

export function assetTotals(holdings: AssetHoldings): AssetTotals {
  const rows = holdings.rows.filter((row) => Number(row.quantity) !== 0)
  const quantity = Number(holdings.total_quantity)
  const known = rows.length > 0 && rows.every((row) => row.avg_cost !== null)
  const invested = known ? rows.reduce((sum, row) => sum + Number(row.avg_cost) * Number(row.quantity), 0) : null
  return {
    quantity,
    value: Number(holdings.total_value_base),
    invested,
    averageBuy: invested !== null && quantity ? invested / quantity : null,
    unrealized: known ? rows.reduce((sum, row) => sum + Number(row.unrealized_base), 0) : null,
  }
}

/** A buy or a sell of the asset on the chart: which point it sits on and how much changed hands. */
export interface TradeMark {
  index: number
  ts: string
  kind: 'buy' | 'sell'
  quantity: number
}

/** The most marks a chart carries: the latest trades of the range. */
const MARK_LIMIT = 4

/** The spot trades of `asset` inside the chart's days, each put on the nearest day; the latest `MARK_LIMIT`, oldest first. */
export function tradeMarks(
  transactions: readonly Transaction[],
  asset: AssetRef,
  points: readonly AssetPoint[],
): TradeMark[] {
  if (points.length < 2) return []
  const symbol = asset.symbol.toUpperCase()
  const first = points[0].ts.slice(0, 10)
  const marks: TradeMark[] = []
  for (const tx of transactions) {
    if (!('trade_spot' in tx)) continue
    const trade = tx.trade_spot
    const bought = trade.bought.asset.symbol.toUpperCase() === symbol
    const sold = trade.sold.asset.symbol.toUpperCase() === symbol
    if (bought === sold) continue
    const day = trade.meta.timestamp.slice(0, 10)
    if (day < first) continue
    const index = points.findIndex((point) => point.ts.slice(0, 10) >= day)
    marks.push({
      index: index < 0 ? points.length - 1 : index,
      ts: trade.meta.timestamp,
      kind: bought ? 'buy' : 'sell',
      quantity: Math.abs(Number(bought ? trade.bought.qty : trade.sold.qty)),
    })
  }
  return marks.sort((left, right) => left.ts.localeCompare(right.ts)).slice(-MARK_LIMIT)
}
