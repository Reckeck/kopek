import { formatDayMonthShort } from '@/shared/lib/format'
import { txSides } from '@/shared/lib/transactions'

export interface GlancePayment {
  id: string
  name: string
  day: string
  /** The sum for `<Money :amount :currency :at>`: the template draws it. */
  amount: string
  currency: string
  at: string
}

/**
 * `Perekrestok · Oct 14 9 $`: a payment in a glance's `Latest payments` —
 * the comment, else who was paid, else the category.
 */
export function glancePayments(
  items: Transaction[],
  names: { side: (side: AccountRef) => string; category: (key: string) => string },
): GlancePayment[] {
  return items.flatMap((tx) => {
    if (!('payment' in tx)) return []
    const body = tx.payment
    const { to } = txSides(tx)
    const name = body.meta.comment || (to ? names.side(to) : names.category(body.meta.categories[0] ?? ''))
    return [
      {
        id: body.meta.id,
        name,
        day: formatDayMonthShort(body.meta.timestamp),
        amount: body.amount,
        currency: body.asset.symbol,
        at: body.meta.timestamp,
      },
    ]
  })
}

/** The last `count` of a glance's payments with the card purchases its figure counts among them, newest first. */
export function withPurchases(
  payments: readonly GlancePayment[],
  purchases: readonly CardPurchaseRow[],
  nameless: string,
  count: number,
): GlancePayment[] {
  const bought = purchases.map((purchase): GlancePayment => {
    const price = purchase.price && purchase.price_currency
    const amount = (price ? purchase.price : purchase.value) ?? '0'
    return {
      id: purchase.event_id,
      name: purchase.shop?.trim() || nameless,
      day: formatDayMonthShort(purchase.time),
      amount: purchase.refund ? `-${amount.replace(/^-/, '')}` : amount,
      currency: (price ? purchase.price_currency : purchase.currency) ?? purchase.currency,
      at: purchase.time,
    }
  })
  return [...payments, ...bought].sort((left, right) => Date.parse(right.at) - Date.parse(left.at)).slice(0, count)
}
