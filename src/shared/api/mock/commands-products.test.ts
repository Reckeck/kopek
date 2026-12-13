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

  it('refuses a line naming a missing product and keeps a typed title without a product', async () => {
    const missing = await refusal(() =>
      mock('add_transaction', payment([{ title: 'X', price: '10', product_id: 'gone' }], 'Лавка')),
    )
    expect(missing?.code).toBe('MISSING')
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
    await mock('merge_products', { input: { from: from.id, into: halva.id } })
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
})
