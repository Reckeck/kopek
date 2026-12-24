/** The product page and the budget block «Товары» (purchase-items W2.4, W2.5) in the mock. */

import { txMeta } from '@/shared/lib/transactions'

import { flows, money } from './analytics/flows'
import { paidPrices } from './ledger/paid-prices'
import { analyticsContext } from './market'
import type { MockBasis } from './period'
import { cleanName, lineProduct, mockProducts, normalizeName, placeOf, purchases } from './products'

/** W2.5: the price history per currency and the places of one product. */
export function productDetail(id: string): ProductDetail {
  const product = mockProducts.find((entry) => entry.id === id)
  if (!product) throw { code: 'MISSING', message: `product ${id}` }
  const bought = purchases()
    .filter((item) => lineProduct(item.line)?.id === id)
    .sort((left, right) => left.secs - right.secs)
  const history: ProductPriceHistory[] = []
  const places = new Map<string, ProductPlace>()
  for (const item of bought) {
    const place = placeOf(item.tx)
    const quantity = item.line.quantity ? Number(item.line.quantity) : 0
    const point: ProductPricePoint = {
      date: txMeta(item.tx).timestamp,
      price: item.paid,
      quantity: item.line.quantity ?? null,
      unit_price: quantity > 0 ? money(Number(item.paid) / quantity) : null,
      tx_id: txMeta(item.tx).id,
      place: place?.label ?? null,
    }
    const series = history.find((entry) => entry.currency === item.currency)
    if (series) series.points.push(point)
    else history.push({ currency: item.currency, points: [point] })
    if (place) {
      places.set(place.key, {
        label: place.label,
        count: (places.get(place.key)?.count ?? 0) + 1,
        last_price: item.paid,
        last_currency: item.currency,
        last_date: point.date,
      })
    }
  }
  return {
    product: structuredClone(product),
    purchase_count: bought.length,
    history: history.sort((left, right) => right.points.length - left.points.length),
    places: [...places.values()].sort((left, right) => right.count - left.count),
  }
}

/**
 * W2.4: per product of a top-level category in a month, in the budget currency. A line is its share of the
 * operation's flow (the mock has no fee split: the whole flow is shared by the price).
 */
export function productsSpending(input: ProductsSpendingInput): ProductsSpending {
  const ctx = analyticsContext()
  const basis = (input.basis ?? 'period') as MockBasis
  const own = flows(ctx, basis).filter(
    (flow) => !flow.incoming && flow.month === input.month && (flow.roots[0] ?? '') === input.category_id,
  )
  const rows = new Map<string, { row: ProductSpending; total: number }>()
  let categoryTotal = 0
  for (const flow of own) {
    if (flow.group !== 'daily' && flow.group !== 'fixed') continue
    categoryTotal += flow.value
    const tx = ctx.transactions.find((entry) => txMeta(entry).id === flow.txId)
    const items = tx ? (txMeta(tx).items ?? []) : []
    if (!tx || !items.length || !('payment' in tx)) continue
    const price = Number(tx.payment.meta.receipt?.amount ?? tx.payment.amount)
    if (!(price > 0)) continue
    const paid = paidPrices(items, txMeta(tx).items_discount)
    for (const [index, line] of items.entries()) {
      const value = Math.round(((flow.value * Number(paid[index])) / price) * 100) / 100
      const product = lineProduct(line)
      const key = product ? `product:${product.id}` : `title:${normalizeName(line.title)}`
      const entry = rows.get(key) ?? {
        row: {
          product_id: product?.id ?? null,
          name: product?.name ?? cleanName(line.title),
          unit: product?.unit ?? null,
          total: '0',
          count: 0,
          average_price: '0',
        },
        total: 0,
      }
      entry.total += value
      entry.row.count += 1
      rows.set(key, entry)
    }
  }
  const products = [...rows.values()]
    .map(({ row, total }) => ({ ...row, total: money(total), average_price: money(total / Math.max(row.count, 1)) }))
    .sort((left, right) => Number(right.total) - Number(left.total) || left.name.localeCompare(right.name))
  const itemsTotal = products.reduce((sum, row) => sum + Number(row.total), 0)
  return {
    currency: ctx.currency.toUpperCase(),
    month: input.month,
    category_id: input.category_id,
    category_total: money(categoryTotal),
    items_total: money(itemsTotal),
    without_items: money(categoryTotal - itemsTotal),
    products,
  }
}
