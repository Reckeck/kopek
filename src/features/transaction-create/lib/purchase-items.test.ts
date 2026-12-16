import { describe, expect, it } from 'vitest'

import { foreignReceipt, paidAmount } from './foreign-charge'
import {
  conversionLoss,
  emptyItem,
  itemsError,
  itemsForKind,
  itemsInput,
  itemsRest,
  itemsSum,
  pickItemsCurrency,
  removeItem,
  withItemsPrice,
  withTypedAmount,
} from './purchase-items'
import { type QuickFormState, emptyQuickForm, quickErrors, quickFormToInput } from './quick-form'

const USDT: AssetRef = {
  symbol: 'USDT',
  name: 'Tether',
  coingecko_id: 'tether',
  chain: 'ethereum',
  contract: null,
  quote: 'USDT',
}
const OWN = ['USDT']
const tag = (price: string, title = '') => ({ title, price })
const form = (patch: Partial<QuickFormState> = {}): QuickFormState => ({
  ...emptyQuickForm('payment', 'card'),
  categories: ['groceries'],
  ...patch,
})
/** The user typed in the tags (the composable keeps the price in step the same way). */
const typeTags = (state: QuickFormState, ...prices: string[]) =>
  withItemsPrice({ ...state, items: prices.map((price) => tag(price)) })

describe('price tags in Quick add (purchase-items W1.3–W1.5)', () => {
  it('amount first, then tags in baht: the amount becomes the charge and the tags the price', () => {
    let state = form({ amount: '36.80', items: [emptyItem()] })
    state = pickItemsCurrency(state, 'THB', OWN)
    state = typeTags(state, '800', '400')
    expect(state).toMatchObject({
      paidFirst: true,
      priceCode: 'thb',
      amount: '1200',
      charged: '36.80',
      chargedOwn: true,
    })
    expect(paidAmount(state)).toBe('36.80')
    expect(foreignReceipt(state)).toEqual({ amount: '1200', currency: 'thb' })
    const input = quickFormToInput(state, USDT)
    expect(input.type === 'payment' && input.amount).toBe('36.80')
    expect(input.common.items).toEqual([
      { title: '', price: '800' },
      { title: '', price: '400' },
    ])
    expect(Object.values(quickErrors(state)).filter(Boolean)).toEqual([])
  })

  it('tags first, then the amount: the same state', () => {
    let state = pickItemsCurrency(form({ items: [emptyItem()] }), 'THB', OWN)
    state = typeTags(state, '800', '400')
    state = { ...state, charged: '36.80', chargedOwn: true }
    expect(foreignReceipt(state)).toEqual({ amount: '1200', currency: 'thb' })
    expect(paidAmount(state)).toBe('36.80')
  })

  it('tags only: the charge is the proposal and the receipt is an estimate; without one the charge is asked', () => {
    let state = typeTags(pickItemsCurrency(form({ items: [emptyItem()] }), 'THB', OWN), '1200')
    expect(state.chargedOwn).toBe(false)
    expect(quickErrors(state).charged).toBeTruthy()
    state = { ...state, charged: '36.04' }
    expect(foreignReceipt(state)).toEqual({ amount: '1200', currency: 'thb', estimated: true })
    expect(quickErrors(state).charged).toBeNull()
  })

  it('a foreign amount first, then tags in its currency: below and equal pass, above is said', () => {
    const priced = form({ priceCode: 'thb', amount: '1200', charged: '36.80', chargedOwn: true })
    const below = { ...priced, items: [tag('800')] }
    expect(itemsError(below)).toBeNull()
    expect(itemsRest(below)).toBe('400')
    const equal = { ...priced, items: [tag('800'), tag('400')] }
    expect(itemsError(equal)).toBeNull()
    expect(itemsRest(equal)).toBeNull()
    const above = { ...priced, items: [tag('800'), tag('401')] }
    expect(itemsError(above)).toBeTruthy()
    expect(withItemsPrice(above).amount).toBe('1200')
  })

  it('changing the tags currency moves the price, the account currency ends it', () => {
    let state = typeTags(pickItemsCurrency(form({ amount: '36.80', items: [emptyItem()] }), 'THB', OWN), '1200')
    state = pickItemsCurrency(state, 'EUR', OWN)
    expect(state).toMatchObject({ priceCode: 'eur', amount: '1200', charged: '36.80', paidFirst: true })
    state = pickItemsCurrency(state, 'USDT', OWN)
    expect(state).toMatchObject({ priceCode: '', amount: '36.80', charged: '', paidFirst: false })
    expect(state.items).toHaveLength(1)
    expect(foreignReceipt(state)).toBeNull()
  })

  it('removing the last tag closes them and what was paid stays the amount', () => {
    let state = typeTags(pickItemsCurrency(form({ amount: '36.80', items: [emptyItem()] }), 'THB', OWN), '1200')
    state = removeItem(state, 0)
    expect(state).toMatchObject({ items: [], paidFirst: false, priceCode: '', amount: '36.80' })
    const two = typeTags(pickItemsCurrency(form({ amount: '36.80', items: [emptyItem()] }), 'THB', OWN), '800', '400')
    expect(removeItem(two, 0).amount).toBe('400')
  })

  it('another kind drops the tags and keeps what was paid', () => {
    const state = typeTags(pickItemsCurrency(form({ amount: '36.80', items: [emptyItem()] }), 'THB', OWN), '1200')
    expect(itemsForKind({ ...state, kind: 'topup' })).toMatchObject({ items: [], amount: '36.80', priceCode: '' })
    expect(quickFormToInput({ ...state, kind: 'topup' }, USDT).common.items).toBeUndefined()
  })

  it('tags in the account currency (cash too) are only a list of what the amount bought', () => {
    const cash = form({ amount: '500', items: [tag('300', 'Rice'), emptyItem()] })
    expect(itemsError(cash)).toBeNull()
    expect(itemsRest(cash)).toBe('200')
    expect(foreignReceipt(cash)).toBeNull()
    expect(quickFormToInput(cash, USDT).common.items).toEqual([{ title: 'Rice', price: '300' }])
    expect(itemsError({ ...cash, items: [tag('600')] })).toBeTruthy()
  })

  describe('an amount left empty is the sum of the tags (purchase-sum S1–S4)', () => {
    it('follows the tags, and is saved as the amount', () => {
      const state = typeTags(typeTags(form(), '300'), '300', '45,5')
      expect(state).toMatchObject({ amount: '345.5', amountFromItems: true })
      expect(itemsRest(state)).toBeNull()
      expect(Object.values(quickErrors(state)).filter(Boolean)).toEqual([])
      const input = quickFormToInput(state, USDT)
      expect(input.type === 'payment' && input.amount).toBe('345.5')
      expect(JSON.stringify(input)).not.toContain('amountFromItems')
    })

    it('a typed amount is never changed, an emptied field is the sum again', () => {
      const typed = withTypedAmount(typeTags(form(), '300'), '500')
      expect(typeTags(typed, '300', '100')).toMatchObject({ amount: '500', amountFromItems: false })
      expect(withTypedAmount(typed, '')).toMatchObject({ amount: '300', amountFromItems: true })
      expect(typeTags(form({ amount: '300' }), '100').amount).toBe('300')
    })

    it('an unreadable price keeps the last sum, no price empties it', () => {
      const state = typeTags(form(), '300')
      expect(typeTags(state, 'x').amount).toBe('300')
      expect(typeTags(state, '')).toMatchObject({ amount: '', amountFromItems: false })
    })

    it('goes with the tags: the last one removed, another kind; a typed one stays', () => {
      const state = typeTags(form(), '300')
      expect(removeItem(state, 0)).toMatchObject({ amount: '', amountFromItems: false, items: [] })
      expect(itemsForKind({ ...state, kind: 'topup' })).toMatchObject({ amount: '', amountFromItems: false })
      expect(removeItem(withTypedAmount(state, '500'), 0).amount).toBe('500')
    })

    it('is no charge when the tags turn to baht, and is their sum again in the own currency', () => {
      const abroad = pickItemsCurrency(typeTags(form(), '300'), 'THB', OWN)
      expect(abroad).toMatchObject({ amount: '300', amountFromItems: false, charged: '', chargedOwn: false })
      expect(pickItemsCurrency(abroad, 'USDT', OWN)).toMatchObject({ amount: '300', amountFromItems: true })
    })

    it('a foreign amount left empty is the price of the tags', () => {
      const priced = typeTags(form({ priceCode: 'thb' }), '1200')
      expect(priced).toMatchObject({ amount: '1200', priceCode: 'thb', paidFirst: false })
    })
  })

  it('a named line without a price is said, an empty line is dropped', () => {
    expect(itemsError(form({ amount: '500', items: [tag('', 'Rice')] }))).toBeTruthy()
    expect(itemsError(form({ amount: '500', items: [tag('0')] }))).toBeTruthy()
    expect(itemsInput(form({ items: [emptyItem(), tag('5', '  Tea ')] }))).toEqual([{ title: 'Tea', price: '5' }])
    expect(itemsSum([tag('1,5'), tag('2')])).toBe('3.5')
    expect(itemsSum([tag('x')])).toBeNull()
  })
})

describe('the loss on the conversion, the same numbers as the core (payment_cost_tests: the spec example)', () => {
  it('1 200 THB charged 36.80 USDT at 33.30 is a loss of 25.4 THB, 2.1 %', () => {
    const loss = conversionLoss('1200', '36.80', '33.3')
    expect(loss).toEqual({ amount: '25.44', percent: '2.12', gain: false })
  })

  it('a charge below the market is a gain; no rate, no figure', () => {
    expect(conversionLoss('1200', '35', '33.3')?.gain).toBe(true)
    expect(conversionLoss('1200', '36.80', null)).toBeNull()
  })
})
