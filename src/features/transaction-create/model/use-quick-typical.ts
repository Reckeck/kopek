import { type Ref, computed } from 'vue'

import { pickOf, useLastPurchaseList, useTopProducts } from '@/entities/product'

import { itemsWithLastList, itemsWithProduct } from '../lib/purchase-items-fill'
import type { QuickFormState } from '../lib/quick-form'

/** Chips under the lines at most (W2.3). */
const TOP_LIMIT = 6

/**
 * Typical purchases of «Что купили» (purchase-items W2.3): «Как в прошлый раз» — the last list at the operation's
 * contact, else in its category — and the most bought products of the category as one-tap chips. `code` is the lines'
 * currency (upper case); a last list in another currency switches the lines to it first.
 */
export function useQuickTypical(form: Ref<QuickFormState>, code: Ref<string>) {
  const category = computed(() => form.value.categories[0] ?? '')
  const lastInput = computed<LastPurchaseListInput | null>(() => {
    const contact = form.value.contactId
    if (!contact && !category.value) return null
    return { ...(contact ? { contact_id: contact } : {}), ...(category.value ? { category_id: category.value } : {}) }
  })
  const last = useLastPurchaseList(lastInput)
  const lastList = computed(() => (lastInput.value && last.data.value?.items.length ? last.data.value : null))

  const topInput = computed<TopProductsInput | null>(() =>
    category.value && code.value
      ? { category_id: category.value, price_currency: code.value.toLowerCase(), limit: TOP_LIMIT }
      : null,
  )
  const top = useTopProducts(topInput)
  /** A product already on a line is not offered again. */
  const chips = computed(() => {
    if (!topInput.value) return []
    const taken = new Set(form.value.items.map((item) => item.productId).filter(Boolean))
    return (top.data.value ?? []).filter((row) => row.product_id && !taken.has(row.product_id)).slice(0, TOP_LIMIT)
  })

  function repeatLast() {
    const list = lastList.value
    if (!list) return
    if (list.price_currency.toUpperCase() !== code.value.toUpperCase()) code.value = list.price_currency
    form.value.items = itemsWithLastList(form.value.items, list)
  }
  function addTop(row: ProductSuggestion) {
    if (!row.product_id) return
    form.value.items = itemsWithProduct(form.value.items, pickOf({ id: row.product_id, name: row.name }, row))
  }
  return { lastList, chips, repeatLast, addTop }
}
