import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { CANDLE_LIMIT } from '../lib/asset-chart'
import { assetTotals, findAsset } from '../lib/asset-view'

/** Coins pegged to a currency have no market of their own to chart. */
const PEGGED = new Set(['USDT', 'USDC', 'DAI', 'FDUSD', 'TUSD', 'USDE', 'PYUSD', 'BUSD', 'USDP', 'GUSD', 'EURC'])

/**
 * Everything the asset screen reads about the asset `key`: the accounts holding it (`get_asset_holdings`), its price
 * alerts, the daily closes for the chart (`get_candles`, in dollars), the day's move (`get_summary`) and its spot trades
 * for the marks. Each query keeps its rows while the next key loads.
 */
export function useAssetView(key: MaybeRefOrGetter<string>) {
  const tree = useStoreTree()
  const alerts = useQuery({
    queryKey: ['price-alerts'],
    queryFn: () => call<PriceAlert[]>('list_price_alerts'),
    placeholderData: keepPreviousData,
  })
  const asset = computed(() => {
    const held = flattenStoreTree(tree.data.value ?? []).flatMap((node) =>
      node.balances.map((balance) => balance.asset),
    )
    return findAsset(
      toValue(key),
      held,
      (alerts.data.value ?? []).map((alert) => alert.asset),
    )
  })
  const ready = computed(() => !tree.isPending.value)

  const holdings = useQuery({
    queryKey: computed(() => ['asset-holdings', toValue(key), asset.value.symbol]),
    queryFn: () => call<AssetHoldings>('get_asset_holdings', { asset: asset.value }),
    enabled: ready,
    placeholderData: keepPreviousData,
  })
  const totals = computed(() => (holdings.data.value ? assetTotals(holdings.data.value) : null))
  const currency = computed(() => holdings.data.value?.base_currency ?? '')

  const symbol = computed(() => asset.value.symbol.toUpperCase())
  const charted = computed(() => asset.value.chain !== 'fiat' && !PEGGED.has(symbol.value))
  const candles = useQuery({
    queryKey: computed(() => ['crypto', 'candles', symbol.value, 1440, CANDLE_LIMIT]),
    queryFn: async () => {
      const input: GetCandlesInput = { symbol: symbol.value, interval_min: 1440, limit: CANDLE_LIMIT }
      return (await call<GetCandlesOutput>('get_candles', { input })).candles
    },
    enabled: charted,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 10 * 60_000,
  })

  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: () => call<PortfolioSummary>('get_summary'),
    staleTime: 60_000,
  })
  const dayChange = computed(() => {
    const stat = summary.data.value?.assets.find((entry) => entry.asset.symbol.toUpperCase() === symbol.value)
    return stat?.change_24h_pct === null || stat === undefined ? null : Number(stat.change_24h_pct)
  })

  const trades = useQuery({
    queryKey: computed(() => ['asset-trades', symbol.value]),
    queryFn: () =>
      call<Transaction[]>('list_transactions', {
        filter: emptyTxFilter({ kinds: ['trade_spot'], text: symbol.value }),
      }),
    enabled: charted,
    placeholderData: keepPreviousData,
  })

  const watching = computed(() =>
    (alerts.data.value ?? []).filter((alert) => alert.asset.symbol.toUpperCase() === symbol.value),
  )

  return { tree, asset, holdings, totals, currency, charted, candles, dayChange, trades, alerts, watching }
}

export type AssetView = ReturnType<typeof useAssetView>
