import { describe, expect, it } from 'vitest'

import { purchaseChange, purchaseErrors, purchaseFormOf } from './purchase-form'
import { purchaseOffer } from './purchase-offer'

const row = (over: Partial<CryptoOpRow> = {}) =>
  ({
    id: 'cev:2',
    kind: 'transfer',
    legs: [{ direction: 'out', symbol: 'ETH', asset_key: 'eth', amount: '0.042' }],
    categories: [],
    by_rule: false,
    ...over,
  }) as CryptoOpRow
const card: CryptoPurchaseDetail = {
  price: '1200',
  price_currency: 'THB',
  price_source: 'source',
  shop: 'Invented Cafe',
  shop_source: 'source',
  state: 'cleared',
  categories: ['food_delivery'],
  categories_guessed: true,
  counted: 'yes',
}
const move = { row: row() }
const described = { row: row({ id: 'card:1' }), purchase: card }

describe('purchaseErrors', () => {
  it('wants a price with its currency for a new purchase', () => {
    const blank = purchaseFormOf(move)
    expect(purchaseErrors(move, blank).price).toBeTruthy()
    expect(purchaseErrors(move, { ...blank, price: '0', currency: 'thb' }).price).toBeTruthy()
    expect(purchaseErrors(move, { ...blank, price: '450' }).price).toBeTruthy()
    expect(purchaseErrors(move, { ...blank, price: '450', currency: 'thb' }).price).toBeNull()
  })

  it('lets a category alone through for a purchase the card gave no price of', () => {
    const detail = { ...described, purchase: { ...card, price: undefined, price_currency: undefined } }
    expect(purchaseErrors(detail, { ...purchaseFormOf(detail), categories: ['groceries'] }).price).toBeNull()
  })
})

describe('purchaseChange', () => {
  it('attaches the price, the currency in capitals and the shop when said', () => {
    const form = { price: '450,5', currency: 'thb', shop: ' ', categories: [] }
    expect(purchaseChange(move, form)).toEqual({
      eventId: 'cev:2',
      attached: { before: null, after: { price: '450.5', price_currency: 'THB' } },
    })
    expect(purchaseChange(move, { ...form, shop: ' Stall ' })?.attached?.after?.shop).toBe('Stall')
  })

  it('writes nothing when nothing changed', () => {
    expect(purchaseChange(described, purchaseFormOf(described))).toBeNull()
  })

  it('writes the category alone and gives a guess back as no category', () => {
    const form = { ...purchaseFormOf(described), categories: ['groceries'] }
    expect(purchaseChange(described, form)).toEqual({
      eventId: 'card:1',
      categories: { before: [], after: ['groceries'] },
    })
    const given = { ...described, purchase: { ...card, categories_guessed: false } }
    expect(purchaseChange(given, form)?.categories?.before).toEqual(['food_delivery'])
  })

  it("keeps the card's own shop the card's when only the price is corrected", () => {
    const form = { ...purchaseFormOf(described), price: '1210' }
    expect(purchaseChange(described, form)?.attached?.after).toEqual({ price: '1210', price_currency: 'THB' })
  })
})

describe('purchaseOffer', () => {
  it('a row offers to attach only to a plain outgoing move', () => {
    expect(purchaseOffer(row())).toEqual({ edit: 'attach', drop: null })
    expect(purchaseOffer(row({ kind: 'swap' })).edit).toBeNull()
    expect(purchaseOffer(row({ own_entry: 'reconciliation' })).edit).toBeNull()
    expect(
      purchaseOffer(row({ legs: [{ direction: 'in', symbol: 'ETH', asset_key: 'eth', amount: '1' }] })).edit,
    ).toBeNull()
  })

  it('takes off only what the user attached', () => {
    const purchase: CryptoOpPurchase = { state: 'cleared', categories_guessed: false }
    expect(purchaseOffer(row({ purchase }))).toEqual({ edit: 'change', drop: 'remove' })
    expect(purchaseOffer(row({ id: 'card:1', purchase }))).toEqual({ edit: 'change', drop: null })
    const attached = { price: '1', price_currency: 'THB' }
    expect(purchaseOffer(row(), { purchase: card, attached, can_attach: true }).drop).toBe('remove')
    expect(purchaseOffer(row({ id: 'card:1' }), { purchase: card, attached, can_attach: true }).drop).toBe('reset')
    expect(purchaseOffer(row(), { can_attach: false })).toEqual({ edit: null, drop: null })
  })
})
