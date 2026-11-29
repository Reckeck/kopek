/** A new property's purchase operation (Q94), as `usecases/money/property_purchase.rs`. */

import { body, txId, txKind } from '@/shared/lib/transactions'

import { mockTransactionFrom } from './ledger'
import { mockPush, mockTransactions, priceOf } from './demo'
import { mockLinkProperty } from './property-links'

type PurchasedStore = { id: string; name: string; property: PropertyInfo | null }

/**
 * Price above zero: the thing comes in on its purchase day, linked to the property — exchanged for the money of
 * `fromId` (a `convert`, the wallet decreases), or an opening top-up with no money moved; else nothing.
 */
export function mockRecordPurchase(store: PurchasedStore, fromId?: string | null) {
  const info = store.property
  if (!info?.purchase_price || Number(info.purchase_price) <= 0) return
  const code = store.id
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 8)
    .toUpperCase()
  const thing = { symbol: `OBJ${code}`, name: store.name, coingecko_id: null, chain: null, contract: null }
  const day = info.purchased_at || new Date().toISOString().slice(0, 10)
  const common = {
    timestamp: `${day}T12:00:00Z`,
    comment: store.name,
    categories: fromId ? [] : ['opening_balance'],
    flow_id: null,
    contact_id: null,
    price_usd: null,
    fx_override: null,
    price: info.purchase_price,
    price_currency: info.currency,
  }
  const money = {
    symbol: info.currency.toUpperCase(),
    name: info.currency.toUpperCase(),
    coingecko_id: null,
    chain: 'fiat' as Chain,
    contract: null,
  }
  const input: TransactionInput = fromId
    ? {
        type: 'convert',
        common,
        from: { account: { store: fromId }, asset: money, amount: info.purchase_price },
        to: { account: { store: store.id }, asset: thing, amount: '1' },
        fee: null,
        rate_override: null,
      }
    : {
        type: 'topup',
        common,
        store_id: store.id,
        asset: thing,
        amount: '1',
        fee: null,
        from: null,
        details: { cash_breakdown: null, unit_price: info.purchase_price, network: null, tx_hash: null },
      }
  const tx = mockPush(mockTransactionFrom(input, priceOf))
  mockLinkProperty(txId(tx), store.id)
}

interface Bought {
  timestamp: string
  price: string
  currency: string | null
  id: string
}

/** What one operation says of the thing coming into the property: its day, unit price and currency. */
function boughtBy(tx: Transaction, storeId: string): Bought | null {
  if (txKind(tx) === 'topup') {
    const topup = body(tx, 'topup')
    const price = topup.details.unit_price ?? topup.price.price_base
    if (topup.store_id !== storeId || !price) return null
    return {
      timestamp: topup.meta.timestamp,
      price,
      currency: topup.price.price_base_currency ?? null,
      id: topup.meta.id,
    }
  }
  if (txKind(tx) === 'convert') {
    const convert = body(tx, 'convert')
    if (!('store' in convert.to.account) || convert.to.account.store !== storeId || Number(convert.to.amount) <= 0)
      return null
    const price = String(Number(convert.from.amount) / Number(convert.to.amount))
    return { timestamp: convert.meta.timestamp, price, currency: convert.from.asset.symbol, id: convert.meta.id }
  }
  return null
}

/** The first operation that brought the thing in, as `purchase_of`: its unit price and day, with its id. */
export function mockPurchaseOf(storeId: string): PropertyPurchase | null {
  const first = mockTransactions
    .map((tx) => boughtBy(tx, storeId))
    .filter((row): row is Bought => row !== null)
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp))[0]
  if (!first) return null
  return {
    date: first.timestamp.slice(0, 10),
    unit_price: first.price,
    currency: first.currency?.trim().toLowerCase() || 'usd',
    from_operation: true,
    tx_id: first.id,
  }
}
