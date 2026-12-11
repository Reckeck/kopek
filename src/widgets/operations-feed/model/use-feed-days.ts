import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useConversions } from '@/entities/currency'
import { call } from '@/shared/api/ipc'

import { type FeedDay, entryNet, feedDays } from '../lib/feed-days'
import type { FeedEntry } from '../lib/feed-entries'

/**
 * The feed's rows by day with the totals in the base currency. The rate and the currency's code come with the
 * portfolio summary (the shell keeps it cached); until they are here the headers stand without a sum, so nothing
 * moves when it arrives.
 */
export function useFeedDays(options: {
  on: MaybeRefOrGetter<boolean>
  loaded: MaybeRefOrGetter<readonly FeedEntry[]>
  shown: MaybeRefOrGetter<number>
  total: MaybeRefOrGetter<number>
  storeId: MaybeRefOrGetter<string | null>
  /** Store id → its top-level account: a move inside one is not money in or out. */
  rootOf: (storeId: string) => string
}) {
  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: () => call<PortfolioSummary>('get_summary'),
    placeholderData: (previous: PortfolioSummary | undefined) => previous,
    staleTime: 60_000,
    enabled: computed(() => toValue(options.on)),
  })
  const rate = computed(() => Number(summary.data.value?.fx_per_usd) || 0)
  /** The rates are asked for only by a feed with a purchase the budget values in another currency. */
  const base = computed(() => summary.data.value?.base_currency.toLowerCase() ?? '')
  const foreign = computed(() =>
    toValue(options.loaded).some(
      (row) => row.kind === 'purchase' && row.purchase.currency.toLowerCase() !== base.value,
    ),
  )
  const fx = useConversions(computed(() => toValue(options.on) && Boolean(base.value) && foreign.value))
  const list = computed((): FeedDay[] | null =>
    toValue(options.on)
      ? feedDays(
          toValue(options.loaded),
          toValue(options.shown),
          toValue(options.total),
          entryNet({
            fxPerUsd: rate.value,
            rootOf: options.rootOf,
            storeId: toValue(options.storeId),
            toBase: (amount, currency) => fx.convertTo(amount, currency, base.value),
          }),
        )
      : null,
  )
  /** The base currency's code once the totals can be shown; `null` hides them. */
  const currency = computed(() => (rate.value > 0 ? (summary.data.value?.base_currency ?? null) : null))
  return { list, currency }
}
