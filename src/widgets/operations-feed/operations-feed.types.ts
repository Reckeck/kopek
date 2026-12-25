import type { FeedFilterKind, FeedScope } from './lib/feed-filter'

export interface OperationsFeedProps {
  title: string
  /** The part of the journal the host page shows; the user cannot widen it. */
  locked?: FeedScope
  /** What the user may narrow the feed by; a field the scope fixes is never offered. */
  filters?: FeedFilterKind[]
  /** Rows before «Показать ещё». */
  rows?: number
  /** The host's own rows instead of a query (a statement's day, a goal's deposits); `locked` then only leads to the journal. */
  items?: Transaction[]
  /** The figure over the feed counts card purchases of the crypto module: the feed lists them too (a scope with a period). */
  purchases?: boolean
  /** With `items`: the host's own card purchases, in their places by time. */
  purchaseItems?: readonly CardPurchaseRow[]
  /** The host's own rows are still loading. */
  pending?: boolean
  /** The wallet whose side of the amounts the rows show. */
  storeId?: string | null
  /** `compact` (default): a card's short rows; `default`: the journal's row, its sum a hover target (Home). */
  density?: 'default' | 'compact'
  /** Day headers with the day's total, a month's header where the rows span months; off for a feed that is one day. */
  totals?: boolean
  /** Rows name their day (off when the feed is one day). */
  dated?: boolean
  /** The day ends the row's line («Яндекс Go · 17 ноября»). */
  dayLast?: boolean
  /** The total count beside the title. */
  counted?: boolean
  emptyTitle?: string
  /** No card around it: the feed sits inside a detail panel. */
  bare?: boolean
  /** In a detail panel: the feed takes the height left under the blocks above it and its rows scroll there, whatever their number. */
  fill?: boolean
  /** Side padding of the head and the rows: a card's or a panel's. */
  pad?: 'card' | 'panel'
  /** A tag beside a row's title, by operation id (the month's reading: «из ноября», «за январь»). */
  marks?: Record<string, string>
  /** «Открыть в журнале» under «⋯». */
  journal?: boolean
}
