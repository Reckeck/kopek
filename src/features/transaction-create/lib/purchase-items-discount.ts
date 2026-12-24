import { decimalAdd, decimalCmp, decimalShare, decimalSub, parseDecimal } from '@/shared/lib/decimal'

import type { QuickItem } from './purchase-items'

/**
 * Discounts of «Что купили» (item-discount), as `kopek-money::purchase_items` counts them: a line pays its price less
 * its own discount, the receipt's discount comes off the sum of the lines. Typed as an amount or as a percent (`pct`)
 * of what it comes off; stored as an amount.
 */
export interface ItemsDiscount {
  itemsDiscount?: string
  itemsDiscountPct?: boolean
}

/** The amount a typed discount takes off `base`: `''` when blank, `null` while unreadable; a percent is rounded to cents. */
export function discountAmount(
  value: string | undefined,
  pct: boolean | undefined,
  base: string | null,
): string | null {
  const raw = (value ?? '').trim()
  if (!raw) return ''
  const typed = parseDecimal(raw)
  if (typed === null) return null
  if (!pct) return typed
  return base === null ? null : decimalShare(base, typed, '100', 2)
}

/** What a line paid after its own discount; `null` while its price or discount is unreadable. */
export function linePaid(item: QuickItem): string | null {
  const price = parseDecimal(item.price)
  if (price === null) return null
  const off = discountAmount(item.discount, item.discountPct, price)
  if (off === null) return null
  return off === '' ? price : decimalSub(price, off)
}

/** A line's discount as an amount, `null` without one (or while it is unreadable). */
export function lineDiscount(item: QuickItem): string | null {
  const off = discountAmount(item.discount, item.discountPct, parseDecimal(item.price))
  return off && decimalCmp(off, '0') === 1 ? off : null
}

/** The receipt's discount as an amount off `lines` (their sum after their own discounts); `''` blank, `null` unreadable. */
export const receiptDiscount = (form: ItemsDiscount, lines: string | null): string | null =>
  discountAmount(form.itemsDiscount, form.itemsDiscountPct, lines === '' ? '0' : lines)

/** `lines` less the receipt's discount: the total of the list; `''` without lines, `null` while a figure is unreadable. */
export function listTotal(lines: string | null, form: ItemsDiscount): string | null {
  if (lines === null || lines === '') return lines
  const off = receiptDiscount(form, lines)
  if (off === null) return null
  return off === '' ? lines : decimalSub(lines, off)
}

/** «Сэкономлено»: `gross` (the prices) less `total`; `null` when nothing was taken off. */
export function savedOf(gross: string | null, total: string | null): string | null {
  if (!gross || !total) return null
  const saved = decimalSub(gross, total)
  return saved && decimalCmp(saved, '0') === 1 ? saved : null
}

/** The sum of the prices before any discount. */
export function pricesSum(items: readonly QuickItem[]): string {
  return items.reduce((sum, item) => decimalAdd(sum, parseDecimal(item.price) ?? '0') ?? sum, '0')
}
