import { txId, txMeta } from '@/shared/lib/transactions'

/**
 * A row of a list of operations: an operation of the vault, or a card purchase of the crypto module the core placed
 * among them (purchases-journal J1). A purchase is never a vault record: it has no edit, no delete, no bulk action.
 */
export type ListEntry =
  | { kind: 'tx'; id: string; time: number; tx: Transaction }
  | { kind: 'purchase'; id: string; time: number; purchase: CardPurchaseRow }

const moment = (iso: string) => Date.parse(iso) || 0

export const txEntry = (tx: Transaction): ListEntry => ({
  kind: 'tx',
  id: txId(tx),
  time: moment(txMeta(tx).timestamp),
  tx,
})
export const purchaseEntry = (purchase: CardPurchaseRow): ListEntry => ({
  kind: 'purchase',
  id: purchase.event_id,
  time: moment(purchase.time),
  purchase,
})

/** A page of the core as rows: its operations, each purchase at the place the core gave it. */
export function pageEntries(page: Pick<TxPage, 'items' | 'purchases'>): ListEntry[] {
  const out = page.items.map(txEntry)
  for (const placed of page.purchases ?? []) out.splice(Math.min(placed.at, out.length), 0, purchaseEntry(placed.row))
  return out
}

/**
 * The host's own rows (a statement's day, a goal's deposits; newest first) with the host's purchases in their places by
 * time; on the same moment the operation stands first, as the core places them.
 */
export function mergeEntries(txs: readonly Transaction[], purchases: readonly CardPurchaseRow[]): ListEntry[] {
  const rows = txs.map(txEntry)
  if (!purchases.length) return rows
  const waiting = purchases.map(purchaseEntry)
  const out: ListEntry[] = []
  for (const row of rows) {
    while (waiting.length && waiting[0].time > row.time) out.push(waiting.shift() as ListEntry)
    out.push(row)
  }
  return [...out, ...waiting]
}

/** The operations of a list of rows: what an operation's card steps through, what a pick can act on. */
export const entryTxs = (entries: readonly ListEntry[]): Transaction[] =>
  entries.flatMap((entry) => (entry.kind === 'tx' ? [entry.tx] : []))

/** What a purchase adds to a sum in the base currency: money out is negative, a refund positive; `null` without a rate. */
export function purchaseNetBase(purchase: Pick<CardPurchaseRow, 'value_base'>): number | null {
  return purchase.value_base === undefined || purchase.value_base === null ? null : -Number(purchase.value_base)
}
