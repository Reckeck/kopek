import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { PRODUCTS_KEY } from './use-product-queries'

/** A product's lines live in operations: a change of the directory re-reads the lists, the operations and the search. */
function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    for (const queryKey of [PRODUCTS_KEY, ['transactions'], ['search-index'], ['entity-card']]) {
      void queryClient.invalidateQueries({ queryKey: [...queryKey] })
    }
  }
}

/** What the combobox made of a pick: a new product, or an old free title adopted with every line that bears it. */
export interface ProductMake {
  name: string
  /** An old free title: its lines are linked too (`adopt_product_title`). */
  adopt: boolean
  categoryId?: string
}

/**
 * «Создать «…»» and an old title picked in the name combobox (W2.2). Nothing to undo in place: the core has no removal
 * of a product, and the line that picked it can simply be cleared.
 */
export function useProductMake() {
  const { t } = useI18n()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (make: ProductMake) =>
      call<Product>(make.adopt ? 'adopt_product_title' : 'create_product', {
        input: { name: make.name, ...(make.categoryId ? { category_id: make.categoryId } : {}) },
      }),
    onSuccess: refresh,
    meta: {
      success: (data, variables) => ({
        text: t((variables as ProductMake).adopt ? 'product.adopted' : 'product.created'),
        description: (data as Product).name,
      }),
      error: 'product.createFailed',
    },
  })
}

export interface ProductChange {
  before: Product
  change: Omit<UpdateProductInput, 'id'>
}

/** What `update_product` needs to put a product back as it was: a left-out field would be kept, so all are given. */
const restore = (product: Product): UpdateProductInput => ({
  id: product.id,
  name: product.name,
  unit: product.unit ?? '',
  category_id: product.category_id ?? '',
  archived: product.archived,
})

/** Rename, unit, default category, archive (W2.5); «Отменить» puts the product back. */
export function useProductUpdate() {
  const { t } = useI18n()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ before, change }: ProductChange) =>
      call<Product>('update_product', { input: { id: before.id, ...change } }),
    onSuccess: refresh,
    meta: {
      success: (data, variables) => {
        const { change } = variables as ProductChange
        const key =
          change.archived === undefined ? 'product.saved' : change.archived ? 'product.archived' : 'product.unarchived'
        return { text: t(key), description: (data as Product).name }
      },
      error: 'product.saveFailed',
      undo: async (_data, variables) => {
        await call<Product>('update_product', { input: restore((variables as ProductChange).before) })
        refresh()
      },
    },
  })
}

/**
 * «Объединить с…» (W2.5): every line of `from` moves to `into` and `from` is gone. No «Отменить»: the core keeps no
 * trace of which lines were `from`'s, so the toast says it cannot be taken back.
 */
export function useProductMerge() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: MergeProductsInput) => call<Product>('merge_products', { input }),
    onSuccess: refresh,
    meta: { success: 'product.merged', error: 'product.mergeFailed' },
  })
}
