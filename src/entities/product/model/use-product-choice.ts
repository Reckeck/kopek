import { type MaybeRefOrGetter, type Ref, computed, toValue } from 'vue'
import { refDebounced } from '@vueuse/core'

import { type ProductPick, matchingRows, offersCreate, pickOf } from '../lib/suggestions'
import { useProductMake } from './use-product-mutations'
import { useProductSuggestions } from './use-product-queries'

/** Rows shown at most: a letter narrows the rest. */
const LIMIT = 50

/**
 * The product select of «Что купили» (purchase-items W2.2, W4.3): the directory and the old free titles that match
 * `typed` — all of them while nothing is typed, the most bought in the category first. While an answer loads only the
 * rows that still match the text stay, and «Создать «…»» waits for the answer (no duplicate). A pick of an old title
 * adopts it first (its other lines join the product), «Создать» makes the product first.
 */
export function useProductChoice(
  typed: Ref<string>,
  source: MaybeRefOrGetter<{ currency: string; categoryId?: string }>,
) {
  const query = refDebounced(typed, 120)
  const input = computed<SuggestProductsInput>(() => {
    const { currency, categoryId } = toValue(source)
    return {
      query: query.value.trim(),
      price_currency: currency.toLowerCase(),
      ...(categoryId ? { category_id: categoryId } : {}),
      limit: LIMIT,
    }
  })
  const suggestions = useProductSuggestions(input, true)
  const answered = computed(
    () =>
      query.value.trim() === typed.value.trim() &&
      suggestions.isSuccess.value &&
      !suggestions.isPlaceholderData.value &&
      !suggestions.isFetching.value,
  )
  const rows = computed(() => {
    const known = suggestions.data.value ?? []
    return answered.value ? known : matchingRows(typed.value, known)
  })
  const unknown = computed(() => offersCreate(typed.value, rows.value))
  const create = computed(() => answered.value && unknown.value)
  /** The place of «Создать» while the answer loads. */
  const searching = computed(
    () => !answered.value && unknown.value && input.value.price_currency !== '' && !suggestions.isError.value,
  )

  const make = useProductMake()
  async function pick(row: ProductSuggestion): Promise<ProductPick> {
    if (row.product_id) return pickOf({ id: row.product_id, name: row.name }, row)
    const product = await make.mutateAsync({ name: row.name, adopt: true, categoryId: toValue(source).categoryId })
    return pickOf(product, row)
  }
  async function createTyped(): Promise<ProductPick> {
    const name = typed.value.trim()
    return pickOf(await make.mutateAsync({ name, adopt: false, categoryId: toValue(source).categoryId }))
  }
  return { rows, answered, create, searching, pending: make.isPending, pick, createTyped }
}
