/** The product directory (purchase-items W2) in the mock, as `kopek-money::products` reads it. */

import { txMeta } from '@/shared/lib/transactions'

import { mockTransactions } from './demo'
import { paidPrices } from './ledger/paid-prices'
import { mockContacts } from './ledger/seed'

export const mockProducts: Product[] = []

export const normalizeName = (name: string) => name.trim().split(/\s+/).join(' ').toLowerCase()
export const cleanName = (name: string) => name.trim().split(/\s+/).join(' ')

export const productNamed = (name: string) =>
  mockProducts.find((product) => normalizeName(product.name) === normalizeName(name))

/** The product a line points at; none for a free line and when it is gone (deleted or merged meanwhile). */
const linkedProduct = (line: PurchaseItem) =>
  line.product_id ? mockProducts.find((product) => product.id === line.product_id) : undefined

/** W3.12a: what a line is read as: the product it points at, else the one not archived that its title names. */
export const lineProduct = (line: PurchaseItem) =>
  linkedProduct(line) ?? mockProducts.find((product) => !product.archived && isFreeLineNamed(line, product.name))

/** A line that points at no product, titled `name`; an empty title names nothing. */
const isFreeLineNamed = (line: PurchaseItem, name: string) =>
  !linkedProduct(line) && !!line.title.trim() && normalizeName(line.title) === normalizeName(name)

/** On a save a line points at the product it is read as; one that is gone is dropped (W3.12). */
export const linkTypedProduct = (line: PurchaseItem): PurchaseItem => ({ ...line, product_id: lineProduct(line)?.id })

export const freeLinesNamed = (name: string) =>
  mockTransactions.flatMap((tx) => (txMeta(tx).items ?? []).filter((line) => isFreeLineNamed(line, name)))

/** The free lines titled `name` are linked to the product. */
export function linkFreeLines(name: string, id: string) {
  for (const line of freeLinesNamed(name)) line.product_id = id
}

export interface MockBought {
  tx: Transaction
  line: PurchaseItem
  /** What the line paid after its own and the receipt's discounts (item-discount). */
  paid: string
  currency: string
  secs: number
}

const paymentOf = (tx: Transaction) => ('payment' in tx ? tx.payment : null)

export const priceCurrency = (tx: Transaction) => {
  const payment = paymentOf(tx)
  if (!payment) return null
  return (payment.meta.receipt?.currency ?? payment.asset.symbol).trim().toLowerCase()
}

export function placeOf(tx: Transaction): { key: string; label: string } | null {
  const payment = paymentOf(tx)
  if (!payment) return null
  const contact = (id: string) => ({
    key: `contact:${id}`,
    label: mockContacts.find((entry) => entry.id === id)?.name ?? '',
  })
  const to = payment.to
  if (to && 'contact' in to) return contact(to.contact.contact_id)
  if (to && 'raw' in to && to.raw.trim()) return rawPlace(to.raw)
  return payment.meta.contact_id ? contact(payment.meta.contact_id) : null
}

export const rawPlace = (name: string) => ({ key: `raw:${normalizeName(name)}`, label: cleanName(name) })

export function purchases(): MockBought[] {
  return mockTransactions.flatMap((tx) => {
    const currency = priceCurrency(tx)
    if (!currency) return []
    const secs = Date.parse(txMeta(tx).timestamp) / 1000 || 0
    const items = txMeta(tx).items ?? []
    const paid = paidPrices(items, txMeta(tx).items_discount)
    return items.map((line, index) => ({ tx, line, paid: paid[index], currency, secs }))
  })
}

function lineKey(line: PurchaseItem) {
  const product = lineProduct(line)
  if (product) return `product:${product.id}`
  const title = normalizeName(line.title)
  return title ? `title:${title}` : null
}

interface Tally {
  count: number
  last: MockBought | null
  lastIn: MockBought | null
  inCategory: boolean
}

function tally(bought: MockBought[], currency: string, inCategory: (tx: Transaction) => boolean) {
  const out = new Map<string, Tally>()
  for (const item of bought) {
    const key = lineKey(item.line)
    if (!key) continue
    const entry = out.get(key) ?? { count: 0, last: null, lastIn: null, inCategory: false }
    entry.count += 1
    entry.inCategory ||= inCategory(item.tx)
    if (!entry.last || entry.last.secs <= item.secs) entry.last = item
    if (item.currency === currency.trim().toLowerCase() && (!entry.lastIn || entry.lastIn.secs <= item.secs))
      entry.lastIn = item
    out.set(key, entry)
  }
  return out
}

function suggestion(product: Product | null, title: string, found: Tally | undefined): ProductSuggestion {
  return {
    product_id: product?.id ?? null,
    name: product?.name ?? cleanName(title),
    unit: product?.unit ?? null,
    category_id: product?.category_id ?? null,
    is_title_only: !product,
    last_price: found?.lastIn?.line.price ?? null,
    last_quantity: found?.lastIn?.line.quantity ?? null,
    purchase_count: found?.count ?? 0,
    last_date: found?.last ? txMeta(found.last.tx).timestamp : null,
  }
}

const covers = (category: string | null | undefined, tx: Transaction) =>
  !!category && txMeta(tx).categories.includes(category)

/** W2.2: the directory and the old free titles, ranked by a prefix match, the category, the count, the recency. */
export function suggestProducts(input: SuggestProductsInput): ProductSuggestion[] {
  const bought = purchases()
  const tallies = tally(bought, input.price_currency, (tx) => covers(input.category_id, tx))
  const wanted = normalizeName(input.query ?? '')
  const rows: { rank: number; inCategory: boolean; row: ProductSuggestion; secs: number }[] = []
  const push = (row: ProductSuggestion, inCategory: boolean, secs: number) => {
    const name = normalizeName(row.name)
    const rank = !wanted || name.startsWith(wanted) ? 0 : name.includes(wanted) ? 1 : -1
    if (rank >= 0) rows.push({ rank, inCategory, row, secs })
  }
  const seen = new Set<string>()
  for (const product of mockProducts.filter((entry) => !entry.archived)) {
    const found = tallies.get(`product:${product.id}`)
    seen.add(normalizeName(product.name))
    const inCategory = !!found?.inCategory || (!!input.category_id && product.category_id === input.category_id)
    push(suggestion(product, '', found), inCategory, found?.last?.secs ?? 0)
  }
  for (const item of bought) {
    const name = normalizeName(item.line.title)
    if (lineProduct(item.line) || !name || seen.has(name)) continue
    seen.add(name)
    const found = tallies.get(`title:${name}`)
    push(suggestion(null, item.line.title, found), !!found?.inCategory, found?.last?.secs ?? 0)
  }
  rows.sort(
    (left, right) =>
      left.rank - right.rank ||
      Number(right.inCategory) - Number(left.inCategory) ||
      right.row.purchase_count - left.row.purchase_count ||
      right.secs - left.secs ||
      left.row.name.localeCompare(right.row.name),
  )
  return rows.slice(0, Math.min(Math.max(input.limit ?? 8, 1), 50)).map((entry) => entry.row)
}

/** W2.3: the most bought products of a category in the last 90 days. */
export function topProducts(input: TopProductsInput, now = Date.now() / 1000): ProductSuggestion[] {
  const since = now - 90 * 86_400
  const recent = purchases().filter(
    (item) => item.secs >= since && lineProduct(item.line) && covers(input.category_id, item.tx),
  )
  const tallies = tally(recent, input.price_currency, () => true)
  return mockProducts
    .filter((product) => !product.archived && tallies.has(`product:${product.id}`))
    .map((product) => {
      const found = tallies.get(`product:${product.id}`)
      return { row: suggestion(product, '', found), secs: found?.last?.secs ?? 0 }
    })
    .sort((left, right) => right.row.purchase_count - left.row.purchase_count || right.secs - left.secs)
    .slice(0, Math.min(Math.max(input.limit ?? 8, 1), 50))
    .map((entry) => entry.row)
}

/** W2.3: the lines of the last purchase at the payee, else in the category. */
export function lastPurchaseList(input: LastPurchaseListInput): LastPurchaseList | null {
  const place = input.contact_id
    ? `contact:${input.contact_id}`
    : input.payee?.trim()
      ? rawPlace(input.payee).key
      : null
  const latest = (pick: (tx: Transaction) => boolean) =>
    mockTransactions
      .filter((tx) => (txMeta(tx).items ?? []).length > 0 && priceCurrency(tx) && pick(tx))
      .sort((left, right) => Date.parse(txMeta(right).timestamp) - Date.parse(txMeta(left).timestamp))[0]
  const byPlace = place ? latest((tx) => placeOf(tx)?.key === place) : undefined
  const tx = byPlace ?? (input.category_id ? latest((entry) => covers(input.category_id, entry)) : undefined)
  if (!tx) return null
  return {
    tx_id: txMeta(tx).id,
    date: txMeta(tx).timestamp,
    price_currency: priceCurrency(tx) ?? '',
    place: placeOf(tx)?.label ?? null,
    by_place: !!byPlace,
    items: (txMeta(tx).items ?? []).map(({ discount: _dropped, ...line }) => ({
      ...line,
      product_id: lineProduct(line)?.id,
    })),
  }
}
