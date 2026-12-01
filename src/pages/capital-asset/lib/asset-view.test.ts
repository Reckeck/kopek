import { describe, expect, it } from 'vitest'

import { assetGeometry, assetPointAt, assetSeries, priceChange } from './asset-chart'
import { assetFromKey, assetTotals, findAsset, tradeMarks } from './asset-view'

const candle = (day: number, close: number): CandlePoint => ({
  ts: `2026-${String(Math.floor(day / 28) + 1).padStart(2, '0')}-${String((day % 28) + 1).padStart(2, '0')}T00:00:00Z`,
  open: String(close),
  high: String(close),
  low: String(close),
  close: String(close),
  volume: '1',
})

const holding = (quantity: string, avg: string | null, value: string, unrealized: string): AssetHolding => ({
  store_id: 's',
  store_name: 'Ledger',
  path: [],
  root_id: 's',
  archived: false,
  asset: assetFromKey('asset:BTC'),
  quantity,
  avg_cost: avg,
  price_base: '100',
  value_base: value,
  unrealized_base: unrealized,
  price_info: { origin: 'market', source: 'coingecko', at: null },
  peg_valued: false,
})

describe('assetFromKey and findAsset', () => {
  it('reads every kind of key back', () => {
    expect(assetFromKey('asset:BTC').symbol).toBe('BTC')
    expect(assetFromKey('token:ethereum:USDT:0xdac1')).toMatchObject({
      symbol: 'USDT',
      chain: 'ethereum',
      contract: '0xdac1',
    })
    expect(assetFromKey('token:BNB Smart Chain:USDT:0x55d3')).toMatchObject({ chain: 'bsc', contract: '0x55d3' })
    expect(assetFromKey('coin:bitcoin')).toMatchObject({ symbol: 'BITCOIN', coingecko_id: 'bitcoin' })
  })

  it('prefers the full ref an account holds', () => {
    const held = { ...assetFromKey('asset:BTC'), name: 'Bitcoin' }
    expect(findAsset('asset:BTC', [held], []).name).toBe('Bitcoin')
  })
})

describe('assetTotals', () => {
  it('sums what went in when every account knows its buy price', () => {
    const totals = assetTotals({
      asset: assetFromKey('asset:BTC'),
      base_currency: 'RUB',
      total_quantity: '3',
      total_value_base: '300',
      rows: [holding('1', '50', '100', '50'), holding('2', '80', '200', '40')],
    })
    expect(totals).toEqual({ quantity: 3, value: 300, invested: 210, averageBuy: 70, unrealized: 90 })
  })

  it('says nothing about cost when one account does not know it', () => {
    const totals = assetTotals({
      asset: assetFromKey('asset:BTC'),
      base_currency: 'RUB',
      total_quantity: '3',
      total_value_base: '300',
      rows: [holding('1', '50', '100', '50'), holding('2', null, '200', '0')],
    })
    expect(totals.invested).toBeNull()
    expect(totals.averageBuy).toBeNull()
  })
})

describe('asset chart', () => {
  const candles = Array.from({ length: 120 }, (_, day) => candle(day, 100 + day))

  it('scales the closes so the last one is today’s value', () => {
    const series = assetSeries(candles, 'month', 2, 438)
    expect(series).toHaveLength(31)
    expect(series.at(-1)?.value).toBeCloseTo(876)
    expect(assetSeries(candles, 'all', 2, 438)).toHaveLength(120)
    expect(assetSeries([], 'all', 2, 438)).toEqual([])
  })

  it('measures the move over a number of days', () => {
    expect(priceChange(candles, 1)).toBeCloseTo((219 / 218 - 1) * 100)
    expect(priceChange(candles.slice(0, 1), 30)).toBeNull()
  })

  it('draws the reference inside the ticks and finds the hovered day', () => {
    const series = assetSeries(candles, 'quarter', 1, 219)
    const geometry = assetGeometry(series, 520, 220, 150)
    expect(geometry?.points).toHaveLength(92)
    expect(geometry?.reference).not.toBeNull()
    expect(Math.min(...(geometry?.ticks ?? []).map((tick) => tick.value))).toBeLessThanOrEqual(150)
    expect(geometry?.labels.length).toBeGreaterThan(0)
    expect(assetPointAt(48, 92, 520)).toBe(0)
    expect(assetPointAt(510, 92, 520)).toBe(91)
  })
})

describe('tradeMarks', () => {
  const points = Array.from({ length: 60 }, (_, day) => ({ ts: candle(day, 1).ts, value: day }))
  const trade = (timestamp: string, bought: string, sold: string, qty: string): Transaction => ({
    trade_spot: {
      meta: { id: timestamp, timestamp } as TxMeta,
      store_id: 's',
      bought: { asset: assetFromKey(`asset:${bought}`), qty, price: {} as PriceStamp },
      sold: { asset: assetFromKey(`asset:${sold}`), qty: '100', price: {} as PriceStamp },
      fee: null,
      liquidity: null,
      order_id: null,
    },
  })

  it('puts the buys and sells of the asset on their day, the rest and older ones left out', () => {
    const marks = tradeMarks(
      [
        trade('2026-02-03T10:00:00Z', 'BTC', 'USDT', '0.004'),
        trade('2025-12-01T10:00:00Z', 'BTC', 'USDT', '1'),
        trade('2026-01-10T10:00:00Z', 'ETH', 'USDT', '1'),
      ],
      assetFromKey('asset:BTC'),
      points,
    )
    expect(marks).toEqual([{ index: 30, ts: '2026-02-03T10:00:00Z', kind: 'buy', quantity: 0.004 }])
  })
})
