import { parseDecimal } from '@/shared/lib/decimal'
import { type FieldError, firstError, positiveAmount, required, sameData } from '@/shared/lib/form'

/** The purchase as the form edits it; a blank shop means «not said». */
export interface PurchaseForm {
  price: string
  currency: string
  shop: string
  categories: string[]
}

export type PurchaseField = 'price'

/** One side of a change: what is attached and the categories the user gave (none: the app guesses them). */
export interface PurchaseChange {
  eventId: string
  attached?: { before: AttachedPurchase | null; after: AttachedPurchase | null }
  categories?: { before: string[]; after: string[] }
}

type Source = Pick<CryptoOperationDetail, 'row' | 'purchase' | 'attached'>

/** What the form opens with: the purchase as it stands now, whoever described it. */
export function purchaseFormOf({ row, purchase }: Source): PurchaseForm {
  return {
    price: purchase?.price ?? '',
    currency: purchase?.price_currency ?? '',
    shop: purchase?.shop ?? '',
    categories: [...(purchase?.categories ?? row.categories)],
  }
}

const trimmed = (form: PurchaseForm) => ({
  price: parseDecimal(form.price) ?? form.price.trim(),
  currency: form.currency.trim().toUpperCase(),
  shop: form.shop.trim(),
})

/** Whether the price, its currency or the shop differ from what the operation has. */
const purchaseTouched = (detail: Source, form: PurchaseForm) =>
  !sameData(trimmed(purchaseFormOf(detail)), trimmed(form))

/**
 * The price is what makes a purchase, so a new one needs it with its currency. A purchase the card described without a
 * price may still get a category alone.
 */
export function purchaseErrors(detail: Source, form: PurchaseForm): Record<PurchaseField, FieldError> {
  if (detail.purchase && !purchaseTouched(detail, form)) return { price: null }
  return { price: firstError(positiveAmount(form.price), required(form.currency, 'pickCurrency')) }
}

/** The categories that are the user's own: guessed ones and a rule's are nobody's word to put back. */
function ownCategories({ row, purchase }: Source): string[] {
  if (purchase) return purchase.categories_guessed ? [] : purchase.categories
  return row.by_rule ? [] : row.categories
}

/** What a save writes: only what the user changed, with what it replaces so «Отменить» can put it back; `null` — nothing. */
export function purchaseChange(detail: Source, form: PurchaseForm): PurchaseChange | null {
  const change: PurchaseChange = { eventId: detail.row.id }
  if (!detail.purchase || purchaseTouched(detail, form)) {
    const { price, currency, shop } = trimmed(form)
    // A shop the card named itself stays the card's: only another name is the user's.
    const said = shop && !(detail.purchase?.shop_source === 'source' && shop === detail.purchase.shop?.trim())
    change.attached = {
      before: detail.attached ?? null,
      after: { price, price_currency: currency, ...(said ? { shop } : {}) },
    }
  }
  if (!sameData(purchaseFormOf(detail).categories, form.categories))
    change.categories = { before: ownCategories(detail), after: [...form.categories] }
  return change.attached || change.categories ? change : null
}
