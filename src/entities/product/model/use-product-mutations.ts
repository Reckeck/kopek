import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { restoreInput } from '../lib/product-restore'
import { PRODUCTS_KEY } from './use-product-queries'

/**
 * A product's lines live in operations: a change of the directory re-reads the lists, the operations and the search.
 * The page of a product that is `gone` is only marked stale: it is still open for a moment and has nothing to read.
 */
function useRefresh() {
  const queryClient = useQueryClient()
  return (gone?: string) => {
    const gonePage = [...PRODUCTS_KEY, 'detail', gone]
    if (gone) void queryClient.invalidateQueries({ queryKey: gonePage, refetchType: 'none' })
    void queryClient.invalidateQueries({
      queryKey: [...PRODUCTS_KEY],
      predicate: ({ queryKey }) => !gone || !gonePage.every((part, at) => queryKey[at] === part),
    })
    for (const queryKey of [['transactions'], ['search-index'], ['entity-card']]) {
      void queryClient.invalidateQueries({ queryKey })
    }
  }
}

/** A merge, a removal and an edit that took lines return a token: the directory and the lines go back to what they were. */
const takeBack = (undoToken: string) => call<null>('undo_store_change', { input: { token: undoToken } })

/** What the combobox made of a pick: a new product, or an old free title adopted with every line that bears it. */
export interface ProductMake {
  name: string
  /** An old free title: its lines are linked too (`adopt_product_title`). */
  adopt: boolean
  categoryId?: string
}

/**
 * «Создать «…»» and an old title picked in the name combobox (W2.2). Nothing to undo in place: the line that picked
 * it can simply be cleared, and the product's page deletes it.
 */
export function useProductMake() {
  const { t } = useI18n()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (make: ProductMake) =>
      call<Product>(make.adopt ? 'adopt_product_title' : 'create_product', {
        input: { name: make.name, ...(make.categoryId ? { category_id: make.categoryId } : {}) },
      }),
    onSuccess: () => refresh(),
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

/**
 * Rename, unit, default category, archive (W2.5). «Отменить» of an edit that took free lines goes by its token and frees
 * them; any other edit is reversed by another edit, so each of several quick ones can be undone.
 */
export function useProductUpdate() {
  const { t } = useI18n()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ before, change }: ProductChange) =>
      call<UpdatedProduct>('update_product', { input: { id: before.id, ...change } }),
    onSuccess: () => refresh(),
    meta: {
      success: (data, variables) => {
        const { change } = variables as ProductChange
        const key =
          change.archived === undefined ? 'product.saved' : change.archived ? 'product.archived' : 'product.unarchived'
        return { text: t(key), description: (data as Product).name }
      },
      error: 'product.saveFailed',
      undo: (data, variables) => {
        const token = (data as Partial<UpdatedProduct>).undo_token
        const { before, change } = variables as ProductChange
        return token ? takeBack(token) : call<UpdatedProduct>('update_product', { input: restoreInput(before, change) })
      },
    },
  })
}

/** «Объединить с…» (W2.5): every line of `from` moves to `into` and `from` is gone; «Отменить» brings it back (W3.10). */
export function useProductMerge() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: MergeProductsInput) => call<MergedProducts>('merge_products', { input }),
    onSuccess: (_data, { from }) => refresh(from),
    meta: {
      success: 'product.merged',
      error: 'product.mergeFailed',
      undo: (data) => takeBack((data as MergedProducts).undo_token),
    },
  })
}

/** «Удалить» (W3.10): the purchases keep their lines, named by their title; «Отменить» brings the product back. */
export function useProductDelete() {
  const { t } = useI18n()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (product: Product) => call<string>('delete_product', { id: product.id }),
    onSuccess: (_data, product) => refresh(product.id),
    meta: {
      success: (_data, product) => ({ text: t('product.deleted'), description: (product as Product).name }),
      error: 'product.deleteFailed',
      undo: (token) => takeBack(token as string),
    },
  })
}
