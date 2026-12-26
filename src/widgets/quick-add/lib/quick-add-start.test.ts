import { beforeEach, describe, expect, it } from 'vitest'

import { rememberStore, startForm, startMore, walletHere } from './quick-add-start'

const NOW = '2026-11-26T10:00'

describe('startForm', () => {
  beforeEach(() => localStorage.clear())

  it('starts on the first wallet, an expense, now', () => {
    expect(startForm(null, ['a', 'b'], NOW)).toMatchObject({
      kind: 'payment',
      storeId: 'a',
      timestamp: NOW,
      amount: '',
    })
  })

  it('prefers the remembered wallet, then the asked one', () => {
    rememberStore('b')
    expect(startForm(null, ['a', 'b'], NOW).storeId).toBe('b')
    expect(startForm({ storeId: 'a' }, ['a', 'b'], NOW).storeId).toBe('a')
  })

  it('starts on the account used last, but never on one the defaults leave out (an exchange sub-account)', () => {
    rememberStore('spot')
    expect(startForm(null, ['a', 'spot'], NOW, ['a']).storeId).toBe('a')
    rememberStore('b')
    expect(startForm(null, ['a', 'b', 'spot'], NOW, ['a', 'b']).storeId).toBe('b')
  })

  it('starts in the asked currency (a repeat in baht, Q72)', () => {
    expect(startForm({ storeId: 'a', assetCode: 'THB' }, ['a'], NOW)).toMatchObject({
      assetCode: 'THB',
      toAssetCode: '',
    })
    expect(startForm(null, ['a'], NOW).assetCode).toBe('')
  })

  it('opens a payment with a receipt as price + charge, the estimate flag deciding who typed the charge', () => {
    const request = { storeId: 'a', amount: '36.8', receipt: { amount: '1200', currency: 'THB' } }
    expect(startForm(request, ['a'], NOW)).toMatchObject({
      amount: '1200',
      priceCode: 'thb',
      charged: '36.8',
      chargedOwn: true,
    })
    const estimated = { ...request, receipt: { ...request.receipt, estimated: true } }
    expect(startForm(estimated, ['a'], NOW)).toMatchObject({ amount: '1200', charged: '36.8', chargedOwn: false })
    expect(startForm({ storeId: 'a', amount: '36.8' }, ['a'], NOW)).toMatchObject({
      amount: '36.8',
      priceCode: '',
      charged: '',
    })
  })

  it('drops a wallet that is gone and a kind the form does not have', () => {
    rememberStore('gone')
    expect(startForm({ kind: 'trade_spot', amount: '100' }, ['a'], NOW)).toMatchObject({
      storeId: 'a',
      kind: 'payment',
      amount: '100',
    })
  })

  it('starts on a parent that is not on offer when its own money is moved out (Q61)', () => {
    expect(startForm({ kind: 'transfer', storeId: 'bank' }, ['card'], NOW).storeId).toBe('card')
    expect(startForm({ kind: 'transfer', storeId: 'bank', ownMoney: true }, ['card'], NOW).storeId).toBe('bank')
  })

  it('opens on an exchange when asked', () => {
    expect(startForm({ kind: 'convert', amount: '100' }, ['a'], NOW)).toMatchObject({ kind: 'convert', amount: '100' })
  })

  it('takes the kind, category and destination of a request', () => {
    expect(startForm({ kind: 'transfer', toStoreId: 'b', category: 'food' }, ['a', 'b'], NOW)).toMatchObject({
      kind: 'transfer',
      toStoreId: 'b',
      categories: ['food'],
    })
  })

  it('an edit keeps the operation’s wallet even when the list does not offer it, and its moment', () => {
    const edit = {} as Transaction
    const form = startForm(
      { edit, kind: 'payment', storeId: 'group', note: 'n', timestamp: '2026-11-17T19:14:00Z' },
      ['a'],
      NOW,
    )
    expect(form).toMatchObject({ storeId: 'group', note: 'n' })
    expect(form.timestamp).not.toBe(NOW)
  })
})

describe('startMore', () => {
  it('brings the rare fields of an edit or a repeat', () => {
    expect(startMore({ fee: '5', payee: 'Яндекс Go', asDebt: true })).toMatchObject({
      fee: '5',
      payee: 'Яндекс Go',
      asDebt: true,
      files: [],
    })
    expect(startMore(null).fee).toBe('')
  })
})

describe('walletHere', () => {
  const node = (id: string, children: StoreTreeNode[] = []) => ({ store: { id }, children }) as unknown as StoreTreeNode
  const tree = [node('bank', [node('card'), node('savings')]), node('cash')]

  it('starts on the page account when the form offers it', () => {
    expect(walletHere('cash', tree, ['card', 'savings', 'cash'])).toBe('cash')
    expect(walletHere('savings', tree, ['card', 'savings', 'cash'])).toBe('savings')
  })

  it('on a bank with sub-accounts starts on its first sub-account on offer', () => {
    expect(walletHere('bank', tree, ['savings', 'cash'])).toBe('savings')
  })

  it('is empty off a wallet page or for an unknown account', () => {
    expect(walletHere('', tree, ['cash'])).toBe('')
    expect(walletHere('gone', tree, ['cash'])).toBe('')
  })
})

describe('a repeat', () => {
  beforeEach(() => localStorage.clear())
  it('keeps the operation’s wallet even when the pickers do not offer it now', () => {
    rememberStore('a')
    expect(startForm({ repeat: true, storeId: 'parent' }, ['a', 'b'], NOW).storeId).toBe('parent')
    expect(startForm({ storeId: 'parent' }, ['a', 'b'], NOW).storeId).toBe('a')
  })
})

describe('an edit with price tags (purchase-items W1.6)', () => {
  const receipt = { amount: '1200', currency: 'THB' }
  it('tags that name the whole price open with the charge on top', () => {
    const items = [
      { title: '', price: '800' },
      { title: 'Rice', price: '400' },
    ]
    const form = startForm({ storeId: 'a', amount: '36.8', receipt, items }, ['a'], NOW)
    expect(form).toMatchObject({ paidFirst: true, priceCode: 'thb', amount: '1200', charged: '36.8', items })
  })

  it('tags below the price open price first; a receipt without tags opens as before', () => {
    const below = startForm({ storeId: 'a', amount: '36.8', receipt, items: [{ title: '', price: '800' }] }, ['a'], NOW)
    expect(below).toMatchObject({ paidFirst: false, amount: '1200', items: [{ title: '', price: '800' }] })
    expect(startForm({ storeId: 'a', amount: '36.8', receipt }, ['a'], NOW)).toMatchObject({
      paidFirst: false,
      items: [],
    })
  })

  it('an income takes no tags', () => {
    expect(startForm({ kind: 'topup', items: [{ title: '', price: '1' }] }, ['a'], NOW).items).toEqual([])
  })
})
