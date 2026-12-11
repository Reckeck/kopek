import { txId, txMeta } from '@/shared/lib/transactions'

/** A row of the feed: an operation of the journal, or a card purchase the crypto module read (card-fx D20). */
export type FeedEntry =
  | { kind: 'tx'; id: string; time: number; tx: Transaction }
  | { kind: 'purchase'; id: string; time: number; purchase: CardPurchaseRow }

const moment = (iso: string) => Date.parse(iso) || 0

const txEntry = (tx: Transaction): FeedEntry => ({
  kind: 'tx',
  id: txId(tx),
  time: moment(txMeta(tx).timestamp),
  tx,
})
const purchaseEntry = (purchase: CardPurchaseRow): FeedEntry => ({
  kind: 'purchase',
  id: purchase.event_id,
  time: moment(purchase.time),
  purchase,
})

/**
 * The journal's rows (newest first, as they come) with the purchases in their places by time. While the journal has
 * more pages to load (`whole` off) a purchase older than the last loaded operation waits for them: shown now, it would
 * stand above operations that are newer.
 */
export function mergeEntries(
  txs: readonly Transaction[],
  purchases: readonly CardPurchaseRow[],
  whole: boolean,
): FeedEntry[] {
  const rows = txs.map(txEntry)
  if (!purchases.length) return rows
  const last = rows.at(-1)?.time
  const waiting = purchases.map(purchaseEntry).filter((entry) => whole || (last !== undefined && entry.time >= last))
  const out: FeedEntry[] = []
  for (const row of rows) {
    while (waiting.length && waiting[0].time > row.time) out.push(waiting.shift() as FeedEntry)
    out.push(row)
  }
  return [...out, ...waiting]
}

/** Filter fields no purchase can answer to: with one of them set the list holds none. */
const ELSEWHERE: readonly (keyof TxFilter)[] = [
  'contact_id',
  'flow_id',
  'asset',
  'property_id',
  'category_exact',
  'period',
  'with_fee',
  'realized',
  'amount_min',
  'amount_max',
  'auto_only',
  'manual_only',
  'debt_only',
  'with_attachments',
  'unpriced',
]

/**
 * What to ask `list_card_purchases` for a list cut by `filter`, one question per chosen account; `null` — the filter
 * leaves no place for purchases, or has no period (the command wants one).
 */
export function purchaseScopes(filter: TxFilter): ListCardPurchasesInput[] | null {
  if (!filter.from || !filter.to) return null
  if (filter.kinds.length && !filter.kinds.includes('payment')) return null
  if (ELSEWHERE.some((field) => Boolean(filter[field]))) return null
  const period = { from: filter.from, to: filter.to }
  const scope = filter.category === null ? period : { ...period, category: filter.category }
  return filter.scope.store_ids.length ? filter.scope.store_ids.map((id) => ({ ...scope, store_id: id })) : [scope]
}

/** The search of a list over a purchase: every word in its shop, city, wallet or category. */
export function purchaseMatches(
  purchase: CardPurchaseRow,
  text: string | null | undefined,
  categoryName: (keys: readonly string[]) => string,
): boolean {
  const words = (text ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const held = [purchase.shop, purchase.city, purchase.store_name, categoryName(purchase.categories)]
    .join(' ')
    .toLowerCase()
  return words.every((word) => held.includes(word))
}
