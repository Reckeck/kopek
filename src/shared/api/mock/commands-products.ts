/** Commands: the product directory (purchase-items W2, W3), as `commands/products.rs` answers them. */

import { txMeta } from '@/shared/lib/transactions'

import { resolve } from './core'
import type { MockCommands } from './core'
import { money } from './analytics/flows'
import { mockTransactions } from './demo'
import { mockCategories } from './ledger/seed'
import { personalInflation } from './personal-inflation'
import {
  cleanName,
  freeLinesNamed,
  lastPurchaseList,
  linkFreeLines,
  mockProducts,
  normalizeName,
  priceCurrency,
  productNamed,
  suggestProducts,
  topProducts,
} from './products'
import { productDetail, productsSpending } from './products-reads'
import { mockRememberUndo } from './store-change'

const refuse = (code: string, message: string) => Promise.reject({ code, message })

interface SeedProduct {
  name: string
  unit: string | null
  /** Of one unit in roubles a year ago and now: what «Моя инфляция» shows as risers and a faller. */
  price: [from: number, to: number]
  /** Bought at a time; `null` leaves the quantity out, so a product sold by weight has no comparable price. */
  quantity: string | null
}

/** Invented products the demo groceries are linked to on first use. */
const SEED: SeedProduct[] = [
  { name: 'Молоко 3,2%', unit: 'л', price: [89, 104], quantity: '2' },
  { name: 'Хлеб бородинский', unit: 'шт', price: [56, 62], quantity: null },
  { name: 'Рис басмати', unit: 'кг', price: [168, 139], quantity: '1' },
  { name: 'Кофе в зёрнах', unit: 'кг', price: [1480, 1990], quantity: '0.25' },
  { name: 'Масло сливочное', unit: 'шт', price: [189, 239], quantity: '1' },
  { name: 'Сахар', unit: 'кг', price: [72, 78], quantity: null },
]
const SEED_MONTHS = 11

let seeded = false

/** The price of one unit on the way from a year ago to now, by how many months ago `at` was. */
function seedPrice([from, to]: [number, number], at: string): number {
  const [now, date] = [new Date(), new Date(at)]
  const ago = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth()
  return Math.round(to + ((from - to) * Math.min(Math.max(ago, 0), SEED_MONTHS)) / SEED_MONTHS)
}

/**
 * Gives the demo's grocery payments in roubles price tags once: the products above, and «Сыр» as an old free title, so
 * the combobox, «Как в прошлый раз», the chips, the budget block, the product page and «Моя инфляция» all have data.
 * The lines never move money, so every other screen keeps its numbers; they never add up to more than was paid.
 */
export function seedProducts() {
  if (seeded) return
  seeded = true
  if (mockProducts.length) return
  for (const { name, unit } of SEED) {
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
    (tx) =>
      priceCurrency(tx) === 'rub' && txMeta(tx).categories.includes('groceries') && !(txMeta(tx).items ?? []).length,
  )
  groceries.forEach((tx, index) => {
    if (!('payment' in tx)) return
    let rest = Number(tx.payment.meta.receipt?.amount ?? tx.payment.amount)
    const lines: PurchaseItem[] = []
    const add = (line: PurchaseItem) => {
      if (Number(line.price) > rest) return
      rest -= Number(line.price)
      lines.push(line)
    }
    SEED.forEach((entry, at) => {
      if ((index + at) % 3 === 2) return
      add({
        title: entry.name,
        price: money(seedPrice(entry.price, tx.payment.meta.timestamp) * Number(entry.quantity ?? 1)),
        quantity: entry.quantity ?? undefined,
        product_id: mockProducts[at].id,
      })
    })
    if (index % 2 === 0) add({ title: 'Сыр', price: '310' })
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
    linkFreeLines(made.name, made.id)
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
    const renamed = normalizeName(product.name) !== normalizeName(next.name)
    const names = [product, next]
      .filter((named) => renamed && !named.archived && freeLinesNamed(named.name).length > 0)
      .map((named) => named.name)
    const token = names.length ? mockRememberUndo() : null
    for (const name of names) linkFreeLines(name, product.id)
    Object.assign(product, next)
    return resolve({ ...product, undo_token: token })
  },
  merge_products: ({ body }) => {
    const input = body as unknown as MergeProductsInput
    if (input.from === input.into) return refuse('INVALID_INPUT', 'a product cannot be merged into itself')
    const from = mockProducts.findIndex((entry) => entry.id === input.from)
    const into = mockProducts.find((entry) => entry.id === input.into)
    if (from < 0 || !into) return refuse('MISSING', 'product')
    const token = mockRememberUndo()
    for (const tx of mockTransactions) {
      for (const line of itemsOf(tx)) if (line.product_id === input.from) line.product_id = input.into
    }
    const [source] = mockProducts.splice(from, 1)
    if (!source.archived) linkFreeLines(source.name, input.into)
    return resolve({ product: into, undo_token: token })
  },
  delete_product: ({ args }) => {
    const id = String(args?.id)
    const at = mockProducts.findIndex((entry) => entry.id === id)
    if (at < 0) return refuse('MISSING', `product ${id}`)
    const token = mockRememberUndo()
    const [{ name }] = mockProducts.splice(at, 1)
    for (const tx of mockTransactions) {
      for (const line of itemsOf(tx)) {
        if (line.product_id !== id) continue
        line.product_id = undefined
        if (!line.title.trim()) line.title = name
      }
    }
    return resolve(token)
  },
  adopt_product_title: ({ body }) => {
    seedProducts()
    const draft = body as unknown as ProductDraft
    if (!draft.name.trim()) return refuse('INVALID_INPUT', 'a product needs a name')
    let product = productNamed(draft.name)
    if (!product) {
      const made = newProduct(draft)
      if ('error' in made) return refuse(...made.error)
      mockProducts.push(made)
      product = made
    }
    linkFreeLines(draft.name, product.id)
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
  get_personal_inflation: ({ body }) => {
    seedProducts()
    try {
      return resolve(personalInflation(body as unknown as PersonalInflationInput))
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
