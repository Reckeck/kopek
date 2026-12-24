import { describe, expect, it } from 'vitest'

import { itemsError, itemsInput, itemsOfStored, itemsSum, itemsTotal, withItemsPrice } from './purchase-items'
import { discountAmount, lineDiscount, linePaid, pricesSum, savedOf } from './purchase-items-discount'
import { type QuickFormState, emptyQuickForm, quickFormToInput } from './quick-form'

const USDT: AssetRef = {
  symbol: 'USDT',
  name: 'Tether',
  coingecko_id: 'tether',
  chain: 'ethereum',
  contract: null,
  quote: 'USDT',
}
const form = (patch: Partial<QuickFormState> = {}): QuickFormState => ({
  ...emptyQuickForm('payment', 'card'),
  categories: ['groceries'],
  storeId: 'card',
  ...patch,
})

describe('discounts of what was bought (item-discount)', () => {
  it('a discount is an amount or a percent of what it comes off, rounded to cents', () => {
    expect(discountAmount('2', false, '10')).toBe('2')
    expect(discountAmount('15', true, '9.99')).toBe('1.5')
    expect(discountAmount('', true, '10')).toBe('')
    expect(discountAmount('x', false, '10')).toBeNull()
  })

  it('a line pays its price less its own discount', () => {
    expect(linePaid({ title: 'Rice', price: '8', discount: '2' })).toBe('6')
    expect(linePaid({ title: 'Milk', price: '4', discount: '25', discountPct: true })).toBe('3')
    expect(lineDiscount({ title: 'Milk', price: '4', discount: '25', discountPct: true })).toBe('1')
    expect(lineDiscount({ title: 'Milk', price: '4' })).toBeNull()
  })

  it('the total is the lines after theirs less the receipt discount, and the saving is the rest', () => {
    const state = form({
      items: [
        { title: 'Rice', price: '8', discount: '2' },
        { title: 'Milk', price: '4' },
      ],
      itemsDiscount: '10',
      itemsDiscountPct: true,
    })
    expect(itemsSum(state.items)).toBe('10')
    expect(itemsTotal(state)).toBe('9')
    expect(savedOf(pricesSum(state.items), itemsTotal(state))).toBe('3')
    expect(savedOf('12', '12')).toBeNull()
  })

  it('an empty amount is filled from the discounted total and the input carries the amounts', () => {
    const state = withItemsPrice(
      form({
        items: [
          { title: 'Rice', price: '8', discount: '2' },
          { title: 'Milk', price: '4' },
        ],
        itemsDiscount: '1',
      }),
    )
    expect(state.amount).toBe('9')
    expect(itemsInput(state)).toEqual([
      { title: 'Rice', price: '8', discount: '2' },
      { title: 'Milk', price: '4' },
    ])
    expect(quickFormToInput(state, USDT).common.items_discount).toBe('1')
  })

  it('a discount above what it comes off is refused', () => {
    expect(itemsError(form({ amount: '10', items: [{ title: 'Rice', price: '8', discount: '9' }] }))).toBeTruthy()
    expect(itemsError(form({ amount: '10', items: [{ title: 'Rice', price: '8' }], itemsDiscount: '9' }))).toBeTruthy()
    expect(itemsError(form({ amount: '7', items: [{ title: 'Rice', price: '8' }], itemsDiscount: '1' }))).toBeNull()
  })

  it('a stored line opens with its discount as an amount', () => {
    expect(itemsOfStored([{ title: 'Rice', price: '8', discount: '2' }])).toEqual([
      { title: 'Rice', price: '8', discount: '2' },
    ])
  })
})
