import { decimalAdd, decimalCmp, decimalMul, decimalShare, decimalSub, parseDecimal } from '@/shared/lib/decimal'
import { type FieldError, required } from '@/shared/lib/form'
import { i18n } from '@/shared/config/i18n'

import { discountAmount, lineDiscount, linePaid, listTotal, receiptDiscount } from './purchase-items-discount'
import type { QuickFormState } from './quick-form'

/**
 * «Что купили» of an expense (purchase-items W1.3–W1.5): price tags, one currency for all. One state with the price in
 * another currency (card-fx D2): tags in a foreign currency are `priceCode` and the price, the amount typed in the
 * account's currency is the charge. `paidFirst` only says which side the form shows on top: the charge (the user
 * started from what was paid and the tags make the price) or the price (the present way, «Списано» under it).
 */
export interface QuickItem {
  title: string
  /** Plain decimal as typed; blank on a fresh line. */
  price: string
  /** How many of it, plain decimal; blank or absent — not said (W2.2 fills it from the last purchase). */
  quantity?: string
  /** The product of the directory the name was picked from (W2.2); absent — a plain title. */
  productId?: string
  /** What came off this line (item-discount), as typed; `discountPct` — in percent of the price. */
  discount?: string
  discountPct?: boolean
}

/** The core's limits (`kopek-money::purchase_items`). */
export const MAX_ITEMS = 100
export const MAX_ITEM_TITLE = 200

export const emptyItem = (): QuickItem => ({ title: '', price: '' })

/** The lines that say something: a line with neither a name nor a price is dropped on save. */
export const filledItems = (items: readonly QuickItem[]): QuickItem[] =>
  items.filter((item) => item.title.trim() !== '' || item.price.trim() !== '')

/** What the tags paid, each after its own discount; `null` while a figure is unreadable, `''` when no line has a price. */
export function itemsSum(items: readonly QuickItem[]): string | null {
  let sum: string | null = ''
  for (const item of filledItems(items)) {
    if (item.price.trim() === '') continue
    const price = linePaid(item)
    if (price === null || sum === null) return null
    sum = sum === '' ? price : decimalAdd(sum, price)
  }
  return sum
}

/** The total of the list: what the tags paid less the receipt's discount (item-discount). */
export const itemsTotal = (form: Pick<QuickFormState, 'items' | 'itemsDiscount' | 'itemsDiscountPct'>) =>
  listTotal(itemsSum(form.items), form)

/** The receipt's discount the backend takes (`TxCommonInput.items_discount`): an amount, nothing without one. */
export function itemsDiscountInput(form: QuickFormState): { items_discount?: string } {
  if (form.kind !== 'payment' || !filledItems(form.items).length) return {}
  const off = receiptDiscount(form, itemsSum(form.items))
  return off && decimalCmp(off, '0') === 1 ? { items_discount: off } : {}
}

/** The lines the backend takes (`TxCommonInput.items`): the filled ones, names trimmed, prices as numbers. */
export function itemsInput(form: Pick<QuickFormState, 'kind' | 'items'>): PurchaseItem[] {
  if (form.kind !== 'payment') return []
  return filledItems(form.items).map((item) => {
    const quantity = item.quantity ? parseDecimal(item.quantity) : null
    return {
      title: item.title.trim(),
      price: parseDecimal(item.price) ?? item.price.trim(),
      ...(quantity && decimalCmp(quantity, '0') === 1 ? { quantity } : {}),
      ...(item.productId ? { product_id: item.productId } : {}),
      ...(lineDiscount(item) ? { discount: lineDiscount(item) as string } : {}),
    }
  })
}

/** The stored lines as the form edits them. */
export const itemsOfStored = (items: readonly PurchaseItem[] | undefined): QuickItem[] =>
  (items ?? []).map((item) => ({
    title: item.title,
    price: item.price,
    ...(item.quantity ? { quantity: item.quantity } : {}),
    ...(item.product_id ? { productId: item.product_id } : {}),
    ...(item.discount ? { discount: item.discount } : {}),
  }))

/** What the tags are measured against: the price of a foreign payment, else the amount. */
const priceOf = (form: QuickFormState) => form.amount.trim()

/**
 * What is wrong in the tags (said under them on save, rule 13): a line without a price or with a price that is not a
 * positive number, too many lines, a name too long, a sum above the price.
 */
export function itemsError(form: QuickFormState): FieldError {
  if (form.kind !== 'payment' || !form.items.length) return null
  const t = i18n.global.t
  const lines = filledItems(form.items)
  if (lines.length > MAX_ITEMS) return t('quickItems.error.tooMany', { max: MAX_ITEMS })
  for (const line of lines) {
    const missing = required(line.price, 'enterItemPrice')
    if (missing) return missing
    const price = parseDecimal(line.price)
    if (price === null || decimalCmp(price, '0') !== 1) return t('quickItems.error.price')
    if (line.title.trim().length > MAX_ITEM_TITLE) return t('quickItems.error.title', { max: MAX_ITEM_TITLE })
    if (!fitsUnder(discountAmount(line.discount, line.discountPct, price), price)) return t('quickItems.error.discount')
  }
  if (form.paidFirst && !lines.length) return required('', 'enterItemPrice')
  const paid = itemsSum(form.items)
  if (paid && !fitsUnder(receiptDiscount(form, paid), paid)) return t('quickItems.error.receiptDiscount')
  const sum = itemsTotal(form)
  const price = parseDecimal(priceOf(form))
  if (!form.paidFirst && sum && price && decimalCmp(sum, price) === 1) return t('quickItems.error.overPrice')
  return null
}

/** A discount is blank, or above zero and at most what it comes off. */
function fitsUnder(off: string | null, base: string): boolean {
  if (off === '') return true
  return off !== null && decimalCmp(off, '0') === 1 && decimalCmp(off, base) !== 1
}

/** «Остальное»: the part of the price no tag names; `null` without tags, a price or when nothing is left. */
export function itemsRest(form: QuickFormState): string | null {
  const sum = itemsTotal(form)
  const price = parseDecimal(priceOf(form))
  if (!sum || !price || form.paidFirst) return null
  const rest = decimalSub(price, sum)
  return rest && decimalCmp(rest, '0') === 1 ? rest : null
}

/** Back to a plain expense in the account's currency: what was typed as paid becomes the amount again. */
export function leavePaidFirst(form: QuickFormState): QuickFormState {
  if (!form.paidFirst) return form
  return {
    ...form,
    paidFirst: false,
    priceCode: '',
    amount: form.chargedOwn ? form.charged : '',
    amountFromItems: false,
    charged: '',
    chargedOwn: false,
    chargedCode: '',
  }
}

/**
 * The amount of a form whose tags make it: their sum. They make the price of a foreign payment (`paidFirst`) and an
 * amount the user left empty (`amountFromItems`); an amount he typed is never changed.
 */
export function withItemsPrice(form: QuickFormState): QuickFormState {
  const empty = form.kind === 'payment' && (form.amountFromItems || form.amount.trim() === '')
  if (!form.paidFirst && !empty) return form
  const sum = itemsTotal(form)
  if (sum === null) return form
  const amountFromItems = !form.paidFirst && sum !== ''
  if (sum === form.amount && amountFromItems === Boolean(form.amountFromItems)) return form
  return { ...form, amount: sum, amountFromItems }
}

/** The amount typed by the user; an emptied field is the sum of the tags again. */
export const withTypedAmount = (form: QuickFormState, amount: string): QuickFormState =>
  withItemsPrice({ ...form, amount, amountFromItems: false })

/** What the user stated as the amount: nothing while the tags make it. */
const typedAmount = (form: QuickFormState) => (form.amountFromItems ? '' : form.amount.trim())

/**
 * The tags' currency picked (`code`; `own` are the account's own codes, upper case). A foreign one on a form typed in
 * the account's currency turns what was typed into the charge and the tags into the price; on a form that already has
 * a price it changes the price's currency. One of the account's own ends the price: the tags are only a list.
 */
export function pickItemsCurrency(form: QuickFormState, code: string, own: readonly string[]): QuickFormState {
  const upper = code.toUpperCase()
  if (own.includes(upper)) return withItemsPrice({ ...leavePaidFirst(form), priceCode: '' })
  if (form.priceCode) return { ...form, priceCode: code.toLowerCase() }
  const typed = typedAmount(form)
  return withItemsPrice({
    ...form,
    paidFirst: true,
    priceCode: code.toLowerCase(),
    charged: typed,
    chargedOwn: typed !== '',
  })
}

/** A line removed; the last one gone closes the tags, and a price they made goes with them. */
export function removeItem(form: QuickFormState, index: number): QuickFormState {
  const items = form.items.filter((_, at) => at !== index)
  if (items.length) return withItemsPrice({ ...form, items })
  return leavePaidFirst({ ...form, items, amount: typedAmount(form), amountFromItems: false })
}

/** Another kind takes no tags: they go, and a charge typed first stays as the amount. */
export function itemsForKind(form: QuickFormState): QuickFormState {
  if (form.kind === 'payment' || (!form.items.length && !form.paidFirst)) return form
  return {
    ...leavePaidFirst({ ...form, amount: typedAmount(form), amountFromItems: false }),
    items: [],
    itemsDiscount: '',
  }
}

/**
 * The loss on the conversion as the core counts it (`kopek-money::payment_cost`, card-fx D5): `market` is price-currency
 * units per one paid unit; in the price currency `charged × market − price`, in percent of the fair charge
 * `(charged − price / market) / (price / market) × 100`. Negative is a gain. `null` while a figure is missing.
 */
export function conversionLoss(
  price: string,
  charged: string,
  market: string | null,
): { amount: string; percent: string; gain: boolean } | null {
  if (!market || !(Number(price) > 0) || !(Number(charged) > 0)) return null
  const worth = decimalMul(charged, market)
  const loss = worth ? decimalSub(worth, price) : null
  const percent = loss ? decimalShare(loss, '100', price, 2) : null
  if (loss === null || percent === null) return null
  return { amount: decimalShare(loss, '1', '1', 2) ?? loss, percent, gain: decimalCmp(loss, '0') === -1 }
}
