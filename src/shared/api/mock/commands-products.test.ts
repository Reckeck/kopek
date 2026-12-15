import { describe, expect, it } from 'vitest'

import { mockStores, mockTransactions, newStore } from './demo'
import { mock } from './dispatch'
import { mockProducts } from './products'

const RUB: AssetIdent = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: 'fiat', contract: null }
const refusal = async (run: () => Promise<unknown>) => {
  try {
    await run()
    return null
  } catch (error) {
    return error as { code: string; message: string }
  }
}

const card = newStore('Карта товары', 'bank', '#22c55e')
mockStores.push(card)

const payment = (items: PurchaseItem[], payee: string, at = '2026-11-05T09:00:00Z') => ({
  input: {
    type: 'payment',
    common: {
      timestamp: at,
      comment: 'market',
      categories: ['groceries'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      items,
    },
    store_id: card.id,
    asset: RUB,
    amount: '1000',
    fee: null,
    to: { raw: payee },
    details: {},
  },
})

describe('purchase-items W2 in the mock, like the core', () => {
  it('seeds invented products and links demo groceries to them', async () => {
    const products = (await mock('list_products')) as Product[]
    expect(products.length).toBeGreaterThanOrEqual(4)
    const linked = mockTransactions.some((tx) =>
      'payment' in tx ? (tx.payment.meta.items ?? []).some((line) => line.product_id) : false,
    )
    expect(linked).toBe(true)
  })

  it('returns the existing product on a duplicate name and refuses a rename onto another', async () => {
    const tea = (await mock('create_product', { input: { name: '  Зелёный   чай ' } })) as Product
    expect(tea.name).toBe('Зелёный чай')
    const again = (await mock('create_product', { input: { name: 'зелёный ЧАЙ' } })) as Product
    expect(again.id).toBe(tea.id)
    const other = (await mock('create_product', { input: { name: 'Чёрный чай' } })) as Product
    const clash = await refusal(() => mock('update_product', { input: { id: other.id, name: ' зелёный чай' } }))
    expect(clash?.code).toBe('ALREADY_EXISTS')
  })

  it('saves a line naming a missing product as a free title and keeps a typed title without a product', async () => {
    await mock('add_transaction', payment([{ title: 'Соль', price: '10', product_id: 'gone' }], 'Палатка'))
    const list = () => mock('get_last_purchase_list', { input: { payee: 'палатка' } }) as Promise<LastPurchaseList>
    expect((await list()).items[0]).toMatchObject({ title: 'Соль', price: '10', product_id: undefined })
    // The same state can come from another device: the reads take the line as a free title.
    const stored = mockTransactions.flatMap((tx) => ('payment' in tx ? (tx.payment.meta.items ?? []) : [])).at(-1)
    if (stored) stored.product_id = 'gone'
    expect((await list()).items[0].product_id).toBeUndefined()
    const rows = (await mock('suggest_products', {
      input: { query: 'соль', price_currency: 'rub' },
    })) as ProductSuggestion[]
    expect(rows).toMatchObject([{ name: 'Соль', is_title_only: true, product_id: null, purchase_count: 1 }])
    const count = mockProducts.length
    await mock('add_transaction', payment([{ title: 'Халва', price: '100' }], 'Лавка', '2026-11-06T09:00:00Z'))
    expect(mockProducts.length).toBe(count)
  })

  it('adopts an exact title, suggests it with its last price, and repeats the last list at the place', async () => {
    await mock('add_transaction', payment([{ title: 'халва ', price: '120' }], 'Лавка', '2026-11-07T09:00:00Z'))
    const before = (await mock('suggest_products', {
      input: { query: 'хал', price_currency: 'rub' },
    })) as ProductSuggestion[]
    expect(before[0]).toMatchObject({ is_title_only: true, purchase_count: 2, last_price: '120' })
    const halva = (await mock('adopt_product_title', { input: { name: 'Халва' } })) as Product
    const after = (await mock('suggest_products', {
      input: { query: 'хал', price_currency: 'rub' },
    })) as ProductSuggestion[]
    expect(after).toHaveLength(1)
    expect(after[0]).toMatchObject({ product_id: halva.id, purchase_count: 2 })
    const inUsd = (await mock('suggest_products', {
      input: { query: 'хал', price_currency: 'usd' },
    })) as ProductSuggestion[]
    expect(inUsd[0].last_price).toBeNull()
    const last = (await mock('get_last_purchase_list', { input: { payee: ' лавка' } })) as LastPurchaseList
    expect(last).toMatchObject({ by_place: true, place: 'Лавка', price_currency: 'rub' })
    expect(last.items[0].product_id).toBe(halva.id)
  })

  it('merges a product into another and shows its history and places', async () => {
    const from = (await mock('create_product', { input: { name: 'Халва подсолнечная' } })) as Product
    await mock(
      'add_transaction',
      payment([{ title: 'Халва подсолнечная', price: '90', product_id: from.id }], 'Рынок', '2026-11-08T09:00:00Z'),
    )
    const halva = mockProducts.find((product) => product.name === 'Халва') as Product
    const merged = (await mock('merge_products', { input: { from: from.id, into: halva.id } })) as MergedProducts
    expect(merged.product.id).toBe(halva.id)
    expect(mockProducts.some((product) => product.id === from.id)).toBe(false)
    const detail = (await mock('get_product_detail', { id: halva.id })) as ProductDetail
    expect(detail.purchase_count).toBe(3)
    expect(detail.history[0].currency).toBe('rub')
    expect(detail.places.map((place) => place.label).sort()).toEqual(['Лавка', 'Рынок'])
  })

  it('splits a category month into products and the rest', async () => {
    const block = (await mock('get_products_spending', {
      input: { category_id: 'groceries', month: '2026-11' },
    })) as ProductsSpending
    const named = block.products.reduce((sum, row) => sum + Number(row.total), 0)
    expect(Number(block.items_total)).toBeCloseTo(named, 2)
    expect(Number(block.without_items)).toBeCloseTo(Number(block.category_total) - named, 2)
    expect(block.products.some((row) => row.name === 'Халва')).toBe(true)
  })

  it('offers the most bought products of a category and finds products in the palette', async () => {
    const top = (await mock('get_top_products', {
      input: { category_id: 'groceries', price_currency: 'rub' },
    })) as ProductSuggestion[]
    expect(top.length).toBeGreaterThan(0)
    expect(top[0].purchase_count).toBeGreaterThanOrEqual(top[top.length - 1].purchase_count)
    const index = (await mock('get_search_index')) as SearchEntry[]
    expect(index.some((entry) => entry.target.kind === 'product')).toBe(true)
  })

  it('deletes a product, keeps its lines with a title, and undo brings both back', async () => {
    const jam = (await mock('create_product', { input: { name: 'Варенье' } })) as Product
    const lines: PurchaseItem[] = [
      { title: '', price: '250', product_id: jam.id },
      { title: 'Варенье вишнёвое', price: '300', product_id: jam.id },
    ]
    await mock('add_transaction', payment(lines, 'Рынок', '2026-11-09T09:00:00Z'))
    const last = () =>
      mockTransactions.flatMap((tx) => ('payment' in tx ? (tx.payment.meta.items ?? []) : [])).slice(-2)
    const before = structuredClone(last())
    const token = (await mock('delete_product', { id: jam.id })) as string
    expect(mockProducts.some((product) => product.id === jam.id)).toBe(false)
    expect(last().map((line) => [line.title, line.price, line.product_id])).toEqual([
      ['Варенье', '250', undefined],
      ['Варенье вишнёвое', '300', undefined],
    ])
    await mock('undo_store_change', { input: { token } })
    expect(last()).toEqual(before)
    expect(mockProducts.find((product) => product.id === jam.id)).toEqual(jam)
    expect((await refusal(() => mock('delete_product', { id: 'gone' })))?.code).toBe('MISSING')
  })

  it('links a typed name on save, and the free lines when a product takes their name; undo frees them', async () => {
    const free = [{ title: 'Мёд  липовый', price: '300' }]
    await mock('add_transaction', payment(free, 'Рынок', '2026-11-10T09:00:00Z'))
    const last = () => mockTransactions.flatMap((tx) => ('payment' in tx ? (tx.payment.meta.items ?? []) : [])).at(-1)
    const honey = (await mock('create_product', { input: { name: 'мёд липовый' } })) as Product
    expect(last()).toMatchObject({ title: 'Мёд  липовый', product_id: honey.id })
    const nuts = [{ title: 'Орехи', price: '300' }]
    await mock('add_transaction', payment(nuts, 'Рынок', '2026-11-11T09:00:00Z'))
    const renamed = (await mock('update_product', { input: { id: honey.id, name: 'орехи' } })) as UpdatedProduct
    expect(last()?.product_id).toBe(honey.id)
    expect(renamed.undo_token).toEqual(expect.any(String))
    await mock('undo_store_change', { input: { token: renamed.undo_token } })
    expect(last()?.product_id).toBeUndefined()
    await mock('add_transaction', payment([{ title: 'МЁД липовый ', price: '300' }], 'Рынок', '2026-11-12T09:00:00Z'))
    expect(last()).toMatchObject({ title: 'МЁД липовый', product_id: honey.id })
  })

  it('reads an old line by its title as the product, and an edit that takes no lines has no token', async () => {
    const figs = (await mock('create_product', { input: { name: 'Инжир' } })) as Product
    await mock('add_transaction', payment([{ title: 'инжир', price: '410' }], 'Рынок', '2026-11-13T09:00:00Z'))
    const line = mockTransactions
      .flatMap((tx) => ('payment' in tx ? (tx.payment.meta.items ?? []) : []))
      .at(-1) as PurchaseItem
    line.product_id = undefined
    const bought = async () =>
      ((await mock('get_product_detail', { id: figs.id })) as ProductDetail).history.flatMap((entry) => entry.points)
    expect((await bought()).map((point) => point.price)).toEqual(['410'])
    const rows = (await mock('suggest_products', {
      input: { query: 'инжир', price_currency: 'rub' },
    })) as ProductSuggestion[]
    expect(rows).toEqual([expect.objectContaining({ product_id: figs.id, purchase_count: 1, last_price: '410' })])

    const edit = async (change: object) =>
      ((await mock('update_product', { input: { id: figs.id, ...change } })) as UpdatedProduct).undo_token
    expect(await edit({ unit: 'кг' })).toBeNull()
    expect(await edit({ archived: true })).toBeNull()
    expect(await bought()).toEqual([])
    expect(await edit({ archived: false })).toBeNull()
    expect(await edit({ name: 'Инжир сушёный' })).toEqual(expect.any(String))
    expect(await bought()).toHaveLength(1)
  })
})
