/**
 * The mock of the journal with the card purchases of the crypto module (purchases-journal J1-J5), as the core does
 * it: the purchases a filter keeps, merged with the operations newest first and cut page by page, each purchase with
 * its place on the page; the search over both. Invented data only.
 */

import { txMeta } from '@/shared/lib/transactions'

import { mockCovers, mockPurchaseRows } from './commands-crypto-purchases'
import { mockStores } from './demo'
import { mockCategories } from './ledger'

/** A field no purchase answers to: with one of them set the list holds none (J5). */
const ELSEWHERE: readonly (keyof TxFilter)[] = [
  'contact_id',
  'flow_id',
  'property_id',
  'with_fee',
  'realized',
  'auto_only',
  'manual_only',
  'debt_only',
  'with_attachments',
  'unpriced',
]

const inScope = (storeId: string, ids: readonly string[], children: boolean) => {
  let at: string | null | undefined = storeId
  while (at) {
    if (ids.includes(at)) return at === storeId || children
    at = mockStores.find((store) => store.id === at)?.parent_id
  }
  return false
}

const monthSpan = (day: string) => {
  const [year, month] = day.split('-').map(Number)
  const last = new Date(year, month, 0).getDate()
  return { from: `${day.slice(0, 7)}-01`, to: `${day.slice(0, 7)}-${String(last).padStart(2, '0')}` }
}

const categoryNames = (keys: readonly string[]) =>
  keys.map((key) => mockCategories.find((category) => category.key === key)?.name ?? key)

/** The purchases `filter` keeps, newest first. */
export function mockPurchasesFor(filter: TxFilter): CardPurchaseRow[] {
  if (filter.kinds.length && !filter.kinds.includes('payment')) return []
  if (ELSEWHERE.some((field) => Boolean(filter[field]))) return []
  const needle = filter.text?.trim().toLowerCase() ?? ''
  return mockPurchaseRows().filter((row) => {
    if (filter.from && row.day < filter.from) return false
    if (filter.to && row.day > filter.to) return false
    if (filter.period) {
      const own = monthSpan(row.day)
      if (own.from > filter.period.to || own.to < filter.period.from) return false
    }
    if (filter.scope.store_ids.length && !inScope(row.store_id, filter.scope.store_ids, filter.scope.include_children))
      return false
    if (filter.category !== null && filter.category !== undefined) {
      if (
        filter.category === ''
          ? row.categories.length
          : filter.category_exact
            ? !row.categories.includes(filter.category)
            : !mockCovers(row.categories, filter.category)
      )
        return false
    }
    if (filter.asset && row.price_currency?.toLowerCase() !== filter.asset.toLowerCase()) return false
    const value = Math.abs(Number(row.value_base ?? 0))
    if (filter.amount_min && value < Number(filter.amount_min)) return false
    if (filter.amount_max && value > Number(filter.amount_max)) return false
    if (!needle) return true
    return [row.shop, row.city, row.store_name, ...categoryNames(row.categories)]
      .join(' ')
      .toLowerCase()
      .includes(needle)
  })
}

type Row = { tx: Transaction } | { purchase: CardPurchaseRow }
const moment = (row: Row) => Date.parse('tx' in row ? txMeta(row.tx).timestamp : row.purchase.time) || 0

/** Operations and purchases newest first; on the same moment the operation first. */
function merged(txs: readonly Transaction[], purchases: readonly CardPurchaseRow[]): Row[] {
  const waiting: Row[] = purchases.map((purchase) => ({ purchase }))
  const out: Row[] = []
  for (const tx of txs) {
    const row = { tx }
    while (waiting.length && moment(waiting[0]) > moment(row)) out.push(waiting.shift() as Row)
    out.push(row)
  }
  return [...out, ...waiting]
}

function pageOf(rows: readonly Row[], total: number): TxPage {
  const page: TxPage = { items: [], total, purchases: [] }
  rows.forEach((row, at) => {
    if ('tx' in row) page.items.push(row.tx)
    else page.purchases?.push({ at, row: row.purchase })
  })
  if (!page.purchases?.length) delete page.purchases
  return page
}

/** A page of the journal: `txs` are the operations the filter keeps, newest first. */
export function mockJournalPage(
  txs: readonly Transaction[],
  filter: TxFilter,
  offset: number,
  limit: number | null,
  purchases: boolean,
): TxPage {
  const own = filter.card_purchases ? [] : txs
  const rows = merged(own, purchases ? mockPurchasesFor(filter) : [])
  return pageOf(rows.slice(offset, limit === null ? undefined : offset + limit), rows.length)
}

/** The search over the operations `found` and the purchases: by shop, city, wallet, price or value; one limit. */
export function mockSearchPage(found: readonly Transaction[], query: string, limit: number): TxPage {
  const needle = query.trim().toLowerCase()
  const number = needle.replace(/\s/g, '').replace(',', '.')
  const purchases = needle
    ? mockPurchaseRows().filter(
        (row) =>
          [row.shop, row.city, row.store_name].some((name) => name?.toLowerCase().includes(needle)) ||
          (/\d/.test(number) &&
            [row.price, row.value].some(
              (amount) => amount !== undefined && String(amount).replace(/-/, '').startsWith(number),
            )),
      )
    : []
  const rows = merged(found, purchases).slice(0, Math.max(limit, 1))
  return pageOf(rows, rows.length)
}
