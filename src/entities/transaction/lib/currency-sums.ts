import { purchaseFigure } from '@/entities/crypto-tx/@x/transaction'
import { txIsInternal, txPrincipalLegs } from '@/shared/lib/transactions'

import { purchaseNetBase } from './list-entry'

/** Net money in one currency's own units (lower-case code). */
export interface CurrencySum {
  currency: string
  amount: number
}

/** An operation's moves in own units, one per leg; a move between own accounts is nothing. `storeId` keeps one wallet's side. */
export function nativeLegs(
  tx: Transaction,
  rootOf: (storeId: string) => string,
  storeId: string | null = null,
): CurrencySum[] {
  if (txIsInternal(tx, rootOf)) return []
  return txPrincipalLegs(tx)
    .filter((leg) => !storeId || leg.store_id === storeId)
    .map((leg) => ({ currency: leg.asset.symbol.toLowerCase(), amount: Number(leg.amount) }))
}

/** A purchase in the shop's price and currency, else in what the budget counts for it, else in the base value. */
export function nativePurchase(purchase: CardPurchaseRow, baseCurrency: string | null): CurrencySum[] {
  const { main } = purchaseFigure(purchase)
  if (main) return [{ currency: main.currency.toLowerCase(), amount: Number(main.amount) }]
  const base = purchaseNetBase(purchase)
  return base === null || !baseCurrency ? [] : [{ currency: baseCurrency.toLowerCase(), amount: base }]
}

/** Fold `sums` into a per-currency list (a new list; the order is set when the span is closed, see `totalSums`). */
export function addSums(list: readonly CurrencySum[], sums: readonly CurrencySum[]): CurrencySum[] {
  const next = list.map((sum) => ({ ...sum }))
  for (const sum of sums) {
    const found = next.find((item) => item.currency === sum.currency)
    if (found) found.amount += sum.amount
    else next.push({ ...sum })
  }
  return next
}

/**
 * What a header shows when it is not the plain base total: one sum per currency (base first, then by size), or `null`
 * for a total that is empty or all in the base currency — that one is the base total, with its `*`.
 */
export function totalSums(currencies: readonly CurrencySum[], baseCurrency: string): CurrencySum[] | null {
  const base = baseCurrency.toLowerCase()
  if (currencies.length === 0 || (currencies.length === 1 && currencies[0].currency === base)) return null
  return [...currencies].sort(
    (left, right) =>
      Number(right.currency === base) - Number(left.currency === base) ||
      Math.abs(right.amount) - Math.abs(left.amount),
  )
}
