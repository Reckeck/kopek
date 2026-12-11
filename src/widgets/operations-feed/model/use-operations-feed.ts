import { type MaybeRefOrGetter, computed, ref, toValue, watch } from 'vue'

import { useCardPurchases } from '@/entities/crypto-tx'
import { useTxPages } from '@/entities/transaction'

import { type FeedScope, type FeedUserFilter, emptyFeedUser, mergeFeedFilter } from '../lib/feed-filter'
import { mergeEntries, purchaseMatches, purchaseScopes } from '../lib/feed-entries'

/** Rows one «Показать ещё» adds. */
export const FEED_STEP = 20

/** The rows shown out of `loaded`, and how many the next «Показать ещё» adds out of `total`. */
export function feedWindow(loaded: number, total: number, limit: number): { shown: number; next: number } {
  const shown = Math.min(loaded, limit)
  return { shown, next: Math.max(0, Math.min(FEED_STEP, total - shown)) }
}

/**
 * The feed's rows: the journal cut to the host's scope and the user's narrowing, `rows` of them first; `more` grows
 * the list in place by `FEED_STEP`, loading the next page when the loaded ones run out. A new scope or filter starts
 * again from `rows`. With `items` the host gives the rows itself (a statement's day, a goal's deposits): no query,
 * the same growth.
 * A feed under a figure that counts card purchases (`purchases`, or the host's own `purchaseItems`) lists them among the
 * operations, by time.
 */
export function useOperationsFeed(options: {
  scope: MaybeRefOrGetter<FeedScope>
  rows: MaybeRefOrGetter<number>
  items?: MaybeRefOrGetter<Transaction[] | undefined>
  purchases?: MaybeRefOrGetter<boolean>
  purchaseItems?: MaybeRefOrGetter<readonly CardPurchaseRow[]>
  categoryName: (keys: readonly string[]) => string
}) {
  const user = ref<FeedUserFilter>(emptyFeedUser())
  const filter = computed(() => mergeFeedFilter(toValue(options.scope), user.value))
  const given = computed(() => toValue(options.items))
  const pages = useTxPages(filter, () => given.value === undefined)

  const spent = useCardPurchases(() =>
    toValue(options.purchases) && given.value === undefined ? purchaseScopes(filter.value) : null,
  )
  const purchases = computed(() =>
    given.value
      ? (toValue(options.purchaseItems) ?? [])
      : spent.rows.value.filter((row) => purchaseMatches(row, filter.value.text, options.categoryName)),
  )

  const limit = ref(toValue(options.rows))
  watch([filter, () => toValue(options.rows)], () => (limit.value = toValue(options.rows)), { deep: true })

  const loaded = computed(() =>
    mergeEntries(
      given.value ?? pages.rows.value,
      purchases.value,
      given.value !== undefined || !pages.query.hasNextPage.value,
    ),
  )
  const total = computed(() => (given.value ? given.value.length : pages.total.value) + purchases.value.length)
  const frame = computed(() => feedWindow(loaded.value.length, total.value, limit.value))
  const shown = computed(() => loaded.value.slice(0, frame.value.shown))

  function more() {
    limit.value += FEED_STEP
    if (!given.value && limit.value > loaded.value.length && pages.query.hasNextPage.value)
      void pages.query.fetchNextPage()
  }

  return {
    user,
    filter,
    loaded,
    shown,
    total,
    next: computed(() => frame.value.next),
    more,
    pending: computed(() => given.value === undefined && (pages.query.isPending.value || spent.pending.value)),
    error: computed(() => (given.value === undefined ? (pages.query.error.value ?? spent.error.value) : null)),
    loadingMore: computed(() => pages.query.isFetchingNextPage.value),
    retry: () => {
      void pages.query.refetch()
      spent.refetch()
    },
  }
}
