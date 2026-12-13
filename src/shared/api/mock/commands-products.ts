/** Commands: the product directory (purchase-items W2), as `commands/products.rs` answers them. */

import { txMeta } from '@/shared/lib/transactions'

import { resolve } from './core'
import type { MockCommands } from './core'
import { mockTransactions } from './demo'
import { mockCategories } from './ledger/seed'
import { cleanName, lastPurchaseList, mockProducts, productNamed, suggestProducts, topProducts } from './products'
import { productDetail, productsSpending } from './products-reads'

const refuse = (code: string, message: string) => Promise.reject({ code, message })

/** Invented products the demo groceries are linked to on first use: name, unit, share of the payment. */
const SEED: [name: string, unit: string | null, share: number][] = [
  ['Молоко 3,2%', 'л', 0.18],
  ['Хлеб бородинский', 'шт', 0.08],
  ['Рис басмати', 'кг', 0.22],
  ['Кофе в зёрнах', 'кг', 0.3],
]

let seeded = false

/**
 * Gives the demo's grocery payments price tags once: the products above (with a quantity on rice), and «Сыр» as an
 * old free title, so the combobox, «Как в прошлый раз», the chips, the budget block and the product page all have
 * data. The lines never move money, so every other screen keeps its numbers.
 */
export function seedProducts() {
  if (seeded) return
  seeded = true
  if (mockProducts.length) return
  for (const [name, unit] of SEED) {
    mockProducts.push({
      id: crypto.randomUUID(),
      name,
      unit: unit ?? undefined,
      category_id: 'groceries',
      archived: false,
      created_at: new Date().toISOString(),
    })
  }
  const groceries = mockTransactions.filter(
    (tx) => 'payment' in tx && txMeta(tx).categories.includes('groceries') && !(txMeta(tx).items ?? []).length,
  )
  groceries.forEach((tx, index) => {
    if (!('payment' in tx)) return
    const paid = Number(tx.payment.meta.receipt?.amount ?? tx.payment.amount)
    const picked = SEED.map((entry, at) => ({ entry, product: mockProducts[at] })).filter(
      (_entry, at) => (index + at) % 3 !== 2,
    )
    const lines: PurchaseItem[] = picked.map(({ entry, product }) => ({
      title: product.name,
      price: String(Math.max(1, Math.round(paid * entry[2]))),
      quantity: product.unit === 'кг' ? '1' : undefined,
      product_id: product.id,
    }))
    if (index % 2 === 0) lines.push({ title: 'Сыр', price: String(Math.max(1, Math.round(paid * 0.1))) })
    tx.payment.meta.items = lines
  })
}

function categoryOrNull(key: string | null | undefined) {
  const trimmed = key?.trim()
  if (!trimmed) return { ok: true as const, value: null }
  return mockCategories.some((entry) => entry.key === trimmed)
    ? { ok: true as const, value: trimmed }
    : { ok: false as const, value: trimmed }
}

function nameTaken(name: string, except?: string) {
  const taken = productNamed(name)
  return !!taken && taken.id !== except
}

function newProduct(draft: ProductDraft): Product | { error: [string, string] } {
  const name = cleanName(draft.name)
  if (!name) return { error: ['INVALID_INPUT', 'a product needs a name'] }
  if (name.length > 200) return { error: ['INVALID_INPUT', 'the name of a product is too long'] }
  const category = categoryOrNull(draft.category_id)
  if (!category.ok) return { error: ['MISSING', `category ${category.value}`] }
  return {
    id: crypto.randomUUID(),
    name,
    unit: draft.unit ? cleanName(draft.unit) || undefined : undefined,
    category_id: category.value ?? undefined,
    archived: false,
    created_at: new Date().toISOString(),
  }
}

const itemsOf = (tx: Transaction) => txMeta(tx).items ?? []

export const productCommands: MockCommands = {
  list_products: () => {
    seedProducts()
    return resolve(mockProducts)
  },
  create_product: ({ body }) => {
    seedProducts()
    const draft = body as unknown as ProductDraft
    const found = productNamed(draft.name)
    if (found) return resolve(found)
    const made = newProduct(draft)
    if ('error' in made) return refuse(...made.error)
    mockProducts.push(made)
    return resolve(made)
  },
  update_product: ({ body }) => {
    const input = body as unknown as UpdateProductInput
    const product = mockProducts.find((entry) => entry.id === input.id)
    if (!product) return refuse('MISSING', `product ${input.id}`)
    const next = { ...product }
    if (input.name != null) {
      next.name = cleanName(input.name)
      if (!next.name) return refuse('INVALID_INPUT', 'a product needs a name')
      if (nameTaken(next.name, product.id)) return refuse('ALREADY_EXISTS', `a product named «${next.name}» exists`)
    }
    if (input.unit != null) next.unit = cleanName(input.unit) || undefined
    if (input.category_id != null) {
      const category = categoryOrNull(input.category_id)
      if (!category.ok) return refuse('MISSING', `category ${category.value}`)
      next.category_id = category.value ?? undefined
    }
    if (input.archived != null) next.archived = input.archived
    Object.assign(product, next)
    return resolve(product)
  },
  merge_products: ({ body }) => {
    const input = body as unknown as MergeProductsInput
    if (input.from === input.into) return refuse('INVALID_INPUT', 'a product cannot be merged into itself')
    const from = mockProducts.findIndex((entry) => entry.id === input.from)
    const into = mockProducts.find((entry) => entry.id === input.into)
    if (from < 0 || !into) return refuse('MISSING', 'product')
    for (const tx of mockTransactions) {
      for (const line of itemsOf(tx)) if (line.product_id === input.from) line.product_id = input.into
    }
    mockProducts.splice(from, 1)
    return resolve(into)
  },
  adopt_product_title: ({ body }) => {
    seedProducts()
    const draft = body as unknown as ProductDraft
    const wanted = draft.name.trim().toLowerCase()
    if (!wanted) return refuse('INVALID_INPUT', 'a product needs a name')
    let product = productNamed(draft.name)
    if (!product) {
      const made = newProduct(draft)
      if ('error' in made) return refuse(...made.error)
      mockProducts.push(made)
      product = made
    }
    for (const tx of mockTransactions) {
      for (const line of itemsOf(tx)) {
        if (!line.product_id && line.title.trim().toLowerCase() === wanted) line.product_id = product.id
      }
    }
    return resolve(product)
  },
  suggest_products: ({ body }) => {
    seedProducts()
    return resolve(suggestProducts(body as unknown as SuggestProductsInput))
  },
  get_last_purchase_list: ({ body }) => {
    seedProducts()
    return resolve(lastPurchaseList(body as unknown as LastPurchaseListInput))
  },
  get_top_products: ({ body }) => {
    seedProducts()
    return resolve(topProducts(body as unknown as TopProductsInput))
  },
  get_products_spending: ({ body }) => {
    seedProducts()
    try {
      return resolve(productsSpending(body as unknown as ProductsSpendingInput))
    } catch (error) {
      return Promise.reject(error)
    }
  },
  get_product_detail: ({ args }) => {
    seedProducts()
    try {
      return resolve(productDetail(String(args?.id)))
    } catch (error) {
      return Promise.reject(error)
    }
  },
}
