import { describe, expect, it } from 'vitest'

import {
  holdsLastList,
  itemNames,
  itemsWithLastList,
  itemsWithProduct,
  lastListSource,
  lineOfPick,
  unitPrice,
} from './purchase-items-fill'
import { itemsInput, itemsOfStored } from './purchase-items'

const milk = { productId: 'p-milk', name: 'Молоко 3,2%', price: '95', quantity: '2' }

describe('filling «Что купили» from the directory', () => {
  it('a pick fills the name, product, last price and quantity', () => {
    expect(lineOfPick({ title: 'мол', price: '' }, milk)).toEqual({
      title: 'Молоко 3,2%',
      price: '95',
      quantity: '2',
      productId: 'p-milk',
    })
  })

  it('a pick never bought in this currency keeps what was typed', () => {
    expect(lineOfPick({ title: '', price: '120', quantity: '3' }, { ...milk, price: null, quantity: null })).toEqual({
      title: 'Молоко 3,2%',
      price: '120',
      quantity: '3',
      productId: 'p-milk',
    })
  })

  it('another product brings its own price; what was typed on a bare line stays', () => {
    const rice = { productId: 'p-rice', name: 'Рис', price: '240', quantity: null }
    expect(lineOfPick(lineOfPick({ title: '', price: '' }, milk), rice)).toEqual({
      title: 'Рис',
      price: '240',
      productId: 'p-rice',
    })
    expect(lineOfPick({ title: '', price: '800' }, milk)).toEqual({
      title: 'Молоко 3,2%',
      price: '800',
      quantity: '2',
      productId: 'p-milk',
    })
  })

  it('the last list replaces empty lines and follows the typed ones', () => {
    const list = { items: [{ title: 'Хлеб', price: '60', product_id: 'p-bread' }] }
    expect(itemsWithLastList([{ title: '', price: '' }], list)).toEqual([
      { title: 'Хлеб', price: '60', productId: 'p-bread' },
    ])
    expect(itemsWithLastList([{ title: 'Сыр', price: '300' }], list)).toHaveLength(2)
  })

  it('a chip adds a line in place of an empty one', () => {
    expect(itemsWithProduct([{ title: '', price: '' }], milk)).toHaveLength(1)
    expect(itemsWithProduct([{ title: 'Сыр', price: '300' }], milk)).toHaveLength(2)
  })

  it('says where the last list came from', () => {
    const date = '2026-11-12T10:00:00Z'
    expect(lastListSource({ date, place: 'Пятёрочка', by_place: true }, 'в категории')).toMatch(/Пятёрочка$/)
    expect(lastListSource({ date, place: 'Пятёрочка', by_place: false }, 'в категории')).toMatch(/в категории$/)
    expect(lastListSource({ date, place: 'Пятёрочка', by_place: false })).not.toMatch(/·/)
  })

  it('a stored line keeps its product and quantity through the form', () => {
    const stored: PurchaseItem[] = [{ title: 'Рис', price: '240', quantity: '1', product_id: 'p-rice' }]
    expect(itemsInput({ kind: 'payment', items: itemsOfStored(stored) })).toEqual(stored)
  })

  it('knows when the lines already hold the last list, whatever their prices', () => {
    const list: Pick<LastPurchaseList, 'items'> = {
      items: [
        { title: 'Молоко 3,2%', price: '95', product_id: 'p-milk' },
        { title: 'Сыр', price: '300' },
      ],
    }
    const repeated = itemsWithLastList([], list)
    expect(holdsLastList([], list)).toBe(false)
    expect(holdsLastList([{ title: '', price: '' }], list)).toBe(false)
    expect(holdsLastList(repeated, list)).toBe(true)
    expect(
      holdsLastList(
        repeated.map((item) => ({ ...item, price: '1' })),
        list,
      ),
    ).toBe(true)
    expect(holdsLastList(repeated.slice(1), list)).toBe(false)
  })

  it('says what one costs only when that is news', () => {
    expect(unitPrice({ price: '704', quantity: '2' })).toBe('352')
    expect(unitPrice({ price: '100', quantity: '3' })).toBe('33.33')
    expect(unitPrice({ price: '0.04', quantity: '1000' })).toBe('0.00004')
    expect(unitPrice({ price: '704', quantity: '1' })).toBeNull()
    expect(unitPrice({ price: '704' })).toBeNull()
    expect(unitPrice({ price: '', quantity: '2' })).toBeNull()
    expect(unitPrice({ price: '704', quantity: '0' })).toBeNull()
  })

  it('names the lines in one text, a bare price is silent', () => {
    expect(
      itemNames([
        { title: 'Хлеб', price: '60' },
        { title: ' ', price: '5' },
        { title: 'Рис', price: '' },
      ]),
    ).toBe('Хлеб, Рис')
  })
})
