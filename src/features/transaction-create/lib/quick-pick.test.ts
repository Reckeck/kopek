import { describe, expect, it } from 'vitest'

import { followWallet, pickDropped, pickRefused } from './quick-pick'

const form = (kind: 'payment' | 'topup' | 'convert', assetCode = '', priceCode = '') => ({ kind, assetCode, priceCode })
const card = { store: { kind: 'bank', binding: { asset: { symbol: 'RUB' } } } as never, picks: false }
const cash = { store: { kind: 'cash', binding: null } as never, picks: true }
const bank = { store: { kind: 'bank', binding: null } as never, picks: true }

describe('a picked currency follows the account', () => {
  it('goes from cash (written in dollars) to a card as the price of the payment', () => {
    expect(followWallet(form('payment', 'USD'), card, 'RUB')).toEqual({ assetCode: '', priceCode: 'usd' })
  })

  it('goes from a card price to cash as the currency the cash is written in', () => {
    expect(followWallet(form('payment', '', 'usd'), cash, 'RUB')).toEqual({ assetCode: 'USD', priceCode: '' })
  })

  it('keeps a price on an unbound bank account', () => {
    expect(followWallet(form('payment', '', 'usd'), bank, 'RUB')).toEqual({ assetCode: '', priceCode: 'usd' })
  })

  it('drops the pick that is the account own currency', () => {
    expect(followWallet(form('payment', '', 'rub'), card, 'RUB')).toEqual({ assetCode: '', priceCode: '' })
  })

  it('keeps a top-up pick on a bound account and refuses it', () => {
    const topup = form('topup', 'USD')
    expect(followWallet(topup, card, 'RUB')).toEqual({ assetCode: 'USD', priceCode: '' })
    expect(pickRefused(topup, card.store, 'RUB')).toBe(true)
    expect(pickRefused(topup, cash.store, 'RUB')).toBe(false)
  })

  it('a payment abroad is never refused on a card; leaves an exchange alone', () => {
    expect(pickRefused(form('payment', '', 'usd'), card.store, 'RUB')).toBe(false)
    expect(followWallet(form('convert', 'USD'), card, 'RUB')).toEqual({ assetCode: 'USD', priceCode: '' })
  })

  it('resets a crypto price on cash and names it', () => {
    const crypto = form('payment', '', 'usdt')
    expect(followWallet(crypto, cash, 'RUB')).toEqual({ assetCode: '', priceCode: '' })
    expect(pickDropped(crypto, cash.store, 'RUB')).toBe(true)
    expect(pickDropped(crypto, card.store, 'RUB')).toBe(false)
    expect(pickDropped(form('payment', '', 'usd'), cash.store, 'RUB')).toBe(false)
  })
})
