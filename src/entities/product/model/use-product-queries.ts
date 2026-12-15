import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** Every read of the product directory starts with this key: a change of a product or a line invalidates them all. */
export const PRODUCTS_KEY = ['products'] as const

/** The directory itself, archived products included (`list_products`). */
export function useProducts(enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: [...PRODUCTS_KEY, 'list'],
    queryFn: () => call<Product[]>('list_products'),
    enabled: computed(() => toValue(enabled)),
  })
}

/**
 * The rows of the name combobox (W2.2): the directory and old free titles that match `input.query`. While a new answer
 * loads the previous one stays as a placeholder (the field narrows it to the new text), but never across currencies:
 * its prices would be read in the wrong one.
 */
export function useProductSuggestions(
  input: MaybeRefOrGetter<SuggestProductsInput>,
  enabled: MaybeRefOrGetter<boolean>,
) {
  return useQuery({
    queryKey: computed(() => [...PRODUCTS_KEY, 'suggest', toValue(input)]),
    queryFn: () => call<ProductSuggestion[]>('suggest_products', { input: toValue(input) }),
    enabled: computed(() => toValue(enabled) && toValue(input).price_currency !== ''),
    placeholderData: (previous, query) => {
      const asked = query?.queryKey.at(-1) as SuggestProductsInput | undefined
      return asked?.price_currency === toValue(input).price_currency ? previous : undefined
    },
  })
}

/** «Как в прошлый раз» (W2.3): the last list at this place, else in this category; `null` when there is none. */
export function useLastPurchaseList(input: MaybeRefOrGetter<LastPurchaseListInput | null>) {
  return useQuery({
    queryKey: computed(() => [...PRODUCTS_KEY, 'last-list', toValue(input)]),
    queryFn: () => call<LastPurchaseList | null>('get_last_purchase_list', { input: toValue(input) }),
    enabled: computed(() => toValue(input) !== null),
    placeholderData: keepPreviousData,
  })
}

/** The one-tap chips (W2.3): the most bought products of a category, with their last price in `price_currency`. */
export function useTopProducts(input: MaybeRefOrGetter<TopProductsInput | null>) {
  return useQuery({
    queryKey: computed(() => [...PRODUCTS_KEY, 'top', toValue(input)]),
    queryFn: () => call<ProductSuggestion[]>('get_top_products', { input: toValue(input) }),
    enabled: computed(() => toValue(input) !== null),
    placeholderData: keepPreviousData,
  })
}

/** «Товары» of a budget category's month (W2.4). */
export function useProductsSpending(input: MaybeRefOrGetter<ProductsSpendingInput | null>) {
  return useQuery({
    queryKey: computed(() => [...PRODUCTS_KEY, 'spending', toValue(input)]),
    queryFn: () => call<ProductsSpending>('get_products_spending', { input: toValue(input) }),
    enabled: computed(() => toValue(input) !== null),
    placeholderData: keepPreviousData,
  })
}

/** «Моя инфляция» (W3): how the prices of what the user buys moved over the 12 month steps ending in `month`. */
export function usePersonalInflation(month: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: computed(() => [...PRODUCTS_KEY, 'inflation', toValue(month)]),
    queryFn: () => call<PersonalInflation>('get_personal_inflation', { input: { month: toValue(month) } }),
    enabled: computed(() => toValue(enabled)),
    placeholderData: keepPreviousData,
  })
}

/** The product page (W2.5): the product, its price history per currency and the places it was bought at. */
export function useProductDetail(id: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => [...PRODUCTS_KEY, 'detail', toValue(id)]),
    queryFn: () => call<ProductDetail>('get_product_detail', { id: toValue(id) }),
    enabled: computed(() => Boolean(toValue(id))),
    placeholderData: keepPreviousData,
  })
}
