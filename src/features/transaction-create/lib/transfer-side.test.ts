import { describe, expect, it } from 'vitest'

import { emptyQuickForm, quickFormToInput, quickTransferSides } from './quick-form'
import { pickTransferSide, sideContact, sideTakesContact, sideWallet } from './transfer-side'

const rub: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const transfer = () => ({ ...emptyQuickForm('transfer', 'card'), toStoreId: 'bank', amount: '500' })

describe('pickTransferSide', () => {
  it('puts a contact on «Куда» in place of the wallet', () => {
    const form = pickTransferSide(transfer(), 'to', { contact: 'romashka' })
    expect(form.toContactId).toBe('romashka')
    expect(form.toStoreId).toBe('')
    expect(form.storeId).toBe('card')
    expect(quickTransferSides(form)).toEqual({
      from: { store: 'card' },
      to: { contact: { contact_id: 'romashka', account_id: null } },
    })
  })

  it('puts a contact on «Откуда»: the money comes from them onto the wallet', () => {
    const form = pickTransferSide(transfer(), 'from', { contact: 'oleg' })
    expect(form).toMatchObject({ fromContactId: 'oleg', storeId: '', toStoreId: 'bank' })
    const input = quickFormToInput(form, rub)
    if (input.type !== 'transfer') throw new Error('not a transfer')
    expect(input.from).toEqual({ contact: { contact_id: 'oleg', account_id: null } })
    expect(input.to).toEqual({ store: 'bank' })
  })

  it('a wallet picked again clears the contact of that side', () => {
    const withContact = pickTransferSide(transfer(), 'to', { contact: 'romashka' })
    const form = pickTransferSide(withContact, 'to', { wallet: 'cash' })
    expect(form).toMatchObject({ toContactId: '', toStoreId: 'cash' })
  })

  it('a contact turns an exchange into a transfer', () => {
    const form = pickTransferSide({ ...transfer(), kind: 'convert' }, 'to', { contact: 'romashka' })
    expect(form.kind).toBe('transfer')
  })

  it('reads the side back', () => {
    const form = pickTransferSide(transfer(), 'from', { contact: 'oleg' })
    expect(sideContact(form, 'from')).toBe('oleg')
    expect(sideWallet(form, 'from')).toBe('')
    expect(sideWallet(form, 'to')).toBe('bank')
    expect(sideContact(form, 'to')).toBe('')
  })
})

describe('sideTakesContact', () => {
  it('lets only one side of a transfer be a contact', () => {
    const form = pickTransferSide(transfer(), 'to', { contact: 'romashka' })
    expect(sideTakesContact(form, 'to')).toBe(true)
    expect(sideTakesContact(form, 'from')).toBe(false)
    expect(sideTakesContact(transfer(), 'from')).toBe(true)
  })
})
