import { describe, expect, it } from 'vitest'

import { matchingRows, nameKey, offersCreate, pickOf, timesText } from './suggestions'

const row = (name: string, extra: Partial<ProductSuggestion> = {}): ProductSuggestion => ({
  product_id: 'p1',
  name,
  unit: null,
  category_id: null,
  is_title_only: false,
  last_price: null,
  last_quantity: null,
  purchase_count: 0,
  last_date: null,
  ...extra,
})

describe('product suggestions', () => {
  it('compares names case- and space-insensitively', () => {
    expect(nameKey('  Молоко   3,2% ')).toBe('молоко 3,2%')
  })

  it('offers «Создать» only when something is typed and no row is that name', () => {
    expect(offersCreate('', [])).toBe(false)
    expect(offersCreate('мол', [row('Молоко 3,2%')])).toBe(true)
    expect(offersCreate('молоко  3,2%', [row('Молоко 3,2%')])).toBe(false)
  })

  it('keeps of the previous rows only those that contain the text typed now', () => {
    const rows = [row('Молоко 3,2%'), row('Мороженое'), row('Кокосовое молоко')]
    expect(matchingRows('МОЛ', rows).map((entry) => entry.name)).toEqual(['Молоко 3,2%', 'Кокосовое молоко'])
    expect(matchingRows(' молоко  3 ', rows).map((entry) => entry.name)).toEqual(['Молоко 3,2%'])
    expect(matchingRows('рис', rows)).toEqual([])
    expect(matchingRows('', rows)).toHaveLength(3)
  })

  it('fills the line with the last price and quantity in its currency, nothing when never bought in it', () => {
    const product = { id: 'p1', name: 'Рис басмати' }
    expect(pickOf(product, row('Рис басмати', { last_price: '240', last_quantity: '1' }))).toEqual({
      productId: 'p1',
      name: 'Рис басмати',
      price: '240',
      quantity: '1',
    })
    expect(pickOf(product, null)).toEqual({ productId: 'p1', name: 'Рис басмати', price: null, quantity: null })
  })

  it('says how often it was bought', () => {
    expect(timesText(0)).toBe('')
    expect(timesText(4)).toBe('×4')
  })
})
