import { emptyTxFilter } from '@/shared/lib/tx-filter'

/** What the user may narrow a feed by; the host lists the ones that make sense on its page. */
export type FeedFilterKind = 'period' | 'category' | 'account' | 'search'

/** The part of the journal a host page shows: fixed by the page, the user cannot take it off. */
export type FeedScope = Partial<TxFilter>

/** The user's own narrowing inside the scope; local to the widget. */
export type FeedUserFilter = Pick<TxFilter, 'from' | 'to' | 'category' | 'scope' | 'text'>

export function emptyFeedUser(): FeedUserFilter {
  const { from, to, category, scope, text } = emptyTxFilter()
  return { from, to, category, scope, text }
}

/** The filter fields the scope already fixes: the user gets no chip for them. */
export function lockedKinds(scope: FeedScope): Set<FeedFilterKind> {
  const locked = new Set<FeedFilterKind>()
  if (scope.from || scope.to || scope.period) locked.add('period')
  if (scope.category !== undefined && scope.category !== null) locked.add('category')
  if (scope.scope?.store_ids.length || scope.property_id) locked.add('account')
  return locked
}

/** The chips offered: what the host allows, less what its scope fixes, in the host's order. */
export function offeredFilters(scope: FeedScope, allowed: readonly FeedFilterKind[]): FeedFilterKind[] {
  const locked = lockedKinds(scope)
  return allowed.filter((kind) => !locked.has(kind))
}

/** The scope as a whole filter: what its locked chips are read from and what «Открыть в журнале» opens. */
export function scopeFilter(scope: FeedScope): TxFilter {
  return emptyTxFilter(scope)
}

/**
 * The query's filter: the user's narrowing applied inside the scope. A field the scope fixes keeps the scope's value
 * whatever the user's state holds, so the feed can never show what the page does not.
 */
export function mergeFeedFilter(scope: FeedScope, user: FeedUserFilter): TxFilter {
  const locked = lockedKinds(scope)
  const base = scopeFilter(scope)
  return {
    ...base,
    ...(locked.has('period') ? {} : { from: user.from, to: user.to }),
    ...(locked.has('category') ? {} : { category: user.category }),
    ...(locked.has('account') ? {} : { scope: user.scope }),
    text: user.text?.trim() || base.text,
  }
}

/** How many of the user's own conditions are set (the dot on the filter button). */
export function feedUserCount(user: FeedUserFilter): number {
  return [user.from || user.to, user.category !== null, user.scope.store_ids.length, user.text?.trim()].filter(Boolean)
    .length
}
