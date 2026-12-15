import { formatDayMonthShort } from '@/shared/lib/format'

import { type QuickItem, filledItems, itemsOfStored } from './purchase-items'

/**
 * Filling «Что купили» from the directory (purchase-items W2.2–W2.3): a picked product, the last list, a one-tap chip.
 * Lines the user typed are kept; empty ones give way.
 */

/** What a pick brings to its line (`ProductPick` of `entities/product`). */
export interface LinePick {
  productId: string
  name: string
  price: string | null
  quantity: string | null
}

/**
 * The line after its name was picked: the product, its name, its last price and quantity (the quantity field shows only
 * when the product was bought by a count); a typed price stays when it was never bought in this currency.
 */
export function lineOfPick(line: QuickItem, pick: LinePick): QuickItem {
  const { quantity: _quantity, ...rest } = line
  return {
    ...rest,
    title: pick.name,
    productId: pick.productId,
    price: pick.price ?? line.price,
    ...(pick.quantity ? { quantity: pick.quantity } : {}),
  }
}

/** The typed name no longer is the product's: the line becomes a plain title. */
export function lineOfTyping(line: QuickItem, title: string): QuickItem {
  const { productId: _product, ...rest } = line
  return { ...rest, title }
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

/** A chip under the field: its product in the first empty line, else a new line. */
export function itemsWithProduct(items: readonly QuickItem[], pick: LinePick): QuickItem[] {
  const empty = items.findIndex((item) => !item.title.trim() && !item.price.trim())
  if (empty < 0) return [...items, lineOfPick({ title: '', price: '' }, pick)]
  return items.map((item, index) => (index === empty ? lineOfPick(item, pick) : item))
}

/** Where the last list came from: «12 нояб. · Пятёрочка» by the place, «12 нояб. · в этой категории» by the category. */
export function lastListSource(
  list: Pick<LastPurchaseList, 'date' | 'place' | 'by_place'>,
  inCategory: string,
): string {
  const where = list.by_place && list.place ? list.place : inCategory
  return `${formatDayMonthShort(list.date)} · ${where}`
}
