import { decimalCmp, decimalShare, parseDecimal } from '@/shared/lib/decimal'
import { formatDayMonthShort } from '@/shared/lib/format'

import { type QuickItem, emptyItem, filledItems, itemsOfStored } from './purchase-items'

/**
 * Filling «Что купили» from the directory (purchase-items W2.2–W2.3): a picked product, the last list, a one-tap chip.
 * Lines the user typed are kept; empty ones give way. And how a line reads in the list (W4.2).
 */

/** What a pick brings to its line (`ProductPick` of `entities/product`). */
export interface LinePick {
  productId: string
  name: string
  price: string | null
  quantity: string | null
}

/**
 * The line after a product was picked for it: the product, its name, its last price and quantity. A line of another
 * product takes the new one's; what was typed on a line without a product stays.
 */
export function lineOfPick(line: QuickItem, pick: LinePick): QuickItem {
  const typed = line.productId ? null : line
  const quantity = typed?.quantity?.trim() ? typed.quantity : pick.quantity
  return {
    title: pick.name,
    productId: pick.productId,
    price: typed?.price.trim() ? typed.price : (pick.price ?? line.price),
    ...(quantity ? { quantity } : {}),
  }
}

/** «Как в прошлый раз»: the lines typed so far, then the last list's; nothing typed — only the list. */
export function itemsWithLastList(items: readonly QuickItem[], list: Pick<LastPurchaseList, 'items'>): QuickItem[] {
  return [...filledItems(items), ...itemsOfStored(list.items)]
}

/**
 * The lines already hold every product or name of the list: repeating it would only double them. Prices do not count,
 * so correcting one does not offer the list again.
 */
export function holdsLastList(items: readonly QuickItem[], list: Pick<LastPurchaseList, 'items'>): boolean {
  const keyOf = (item: QuickItem) => item.productId ?? `title:${item.title.trim().toLocaleLowerCase()}`
  const held = new Set(filledItems(items).map(keyOf))
  return itemsOfStored(list.items).every((item) => held.has(keyOf(item)))
}

/** A picked product as a new line after the typed ones. */
export const itemsWithProduct = (items: readonly QuickItem[], pick: LinePick): QuickItem[] => [
  ...filledItems(items),
  lineOfPick(emptyItem(), pick),
]

/** Where the last list came from: «12 нояб. · Пятёрочка» by the place, else the date and `inCategory` when given. */
export function lastListSource(
  list: Pick<LastPurchaseList, 'date' | 'place' | 'by_place'>,
  inCategory?: string,
): string {
  const where = list.by_place && list.place ? list.place : inCategory
  return [formatDayMonthShort(list.date), where].filter(Boolean).join(' · ')
}

/** What one costs: the line's price over its quantity, to kopeks; `null` when it says nothing new (none, one, no price). */
export function unitPrice(item: Pick<QuickItem, 'price' | 'quantity'>): string | null {
  const price = parseDecimal(item.price)
  const quantity = parseDecimal(item.quantity ?? '')
  if (!price || !quantity || decimalCmp(price, '0') !== 1 || decimalCmp(quantity, '0') !== 1) return null
  if (decimalCmp(quantity, '1') === 0) return null
  const places = decimalCmp(price, quantity) === -1 ? 6 : 2
  return decimalShare(price, '1', quantity, places)
}

/** The names of the lines in one line of text; a bare price has none. */
export const itemNames = (items: readonly QuickItem[]): string =>
  items
    .map((item) => item.title.trim())
    .filter(Boolean)
    .join(', ')
