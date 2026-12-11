import { afterEach, describe, expect, it, vi } from 'vitest'

import { fiatRef } from '@/shared/lib/asset-ref'
import { toLocalInput } from '@/shared/lib/datetime'

import {
  emptyQuickForm,
  nextInSeries,
  quickAssetCode,
  quickAssetStoreId,
  quickErrors,
  quickFormToInput,
  quickToAssetCode,
} from './quick-form'

const rub: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }

describe('quickErrors', () => {
  it('names every missing field of an empty expense', () => {
    const errors = quickErrors(emptyQuickForm('payment'))
    expect(errors.amount).toBeTruthy()
    expect(errors.storeId).toBeTruthy()
    expect(errors.category).toBeTruthy()
    expect(errors.toStoreId).toBeNull()
  })

  it('wants a destination for a transfer, not a category, and not the same wallet', () => {
    const form = { ...emptyQuickForm('transfer', 'a'), amount: '5' }
    expect(quickErrors(form).category).toBeNull()
    expect(quickErrors(form).toStoreId).toBeTruthy()
    expect(quickErrors({ ...form, toStoreId: 'a' }).toStoreId).toBeTruthy()
    expect(quickErrors({ ...form, toStoreId: 'b' }).toStoreId).toBeNull()
  })

  it('wants a destination wallet and a received amount for an exchange', () => {
    const form = { ...emptyQuickForm('convert', 'a'), amount: '100' }
    const errors = quickErrors(form)
    expect(errors.category).toBeNull()
    expect(errors.toStoreId).toBeTruthy()
    expect(errors.toAmount).toBeTruthy()
    expect(Object.values(quickErrors({ ...form, toStoreId: 'b', toAmount: '92' })).some(Boolean)).toBe(false)
  })

  it('refuses an exchange of a wallet for another of the same asset', () => {
    const form = { ...emptyQuickForm('convert', 'a'), toStoreId: 'b', amount: '100', toAmount: '100' }
    const usd = { ...rub, symbol: 'USD', quote: 'USD' }
    expect(quickErrors(form, { asset: rub, toAsset: rub }).toStoreId).toBeTruthy()
    expect(quickErrors(form, { asset: rub, toAsset: usd }).toStoreId).toBeNull()
    expect(quickErrors(form, { asset: rub, toAsset: null }).toStoreId).toBeNull()
    expect(quickErrors({ ...form, kind: 'transfer' }, { asset: rub, toAsset: rub }).toStoreId).toBeNull()
  })

  it('lets a transfer go to or come from a contact instead of a wallet', () => {
    const out = { ...emptyQuickForm('transfer', 'a'), amount: '5', toContactId: 'c1' }
    expect(quickErrors(out).toStoreId).toBeNull()
    const back = { ...emptyQuickForm('transfer', ''), amount: '5', toStoreId: 'b', fromContactId: 'c1' }
    expect(quickErrors(back).storeId).toBeNull()
    expect(quickAssetStoreId(back)).toBe('b')
  })

  it('refuses a zero amount and a date out of range', () => {
    const form = { ...emptyQuickForm('payment', 'a'), categories: ['food'], amount: '0', timestamp: '1800-01-01T10:00' }
    expect(quickErrors(form).amount).toBeTruthy()
    expect(quickErrors(form).timestamp).toBeTruthy()
    expect(Object.values(quickErrors({ ...form, amount: '1.5', timestamp: '' })).some(Boolean)).toBe(false)
  })
})

describe('quickFormToInput', () => {
  it('builds each kind', () => {
    const base = { ...emptyQuickForm('payment', 's1'), amount: '10', categories: ['food'] }
    expect(quickFormToInput(base, rub)).toMatchObject({
      type: 'payment',
      store_id: 's1',
      amount: '10',
      common: { categories: ['food'] },
    })
    expect(quickFormToInput({ ...base, kind: 'topup' }, rub)).toMatchObject({ type: 'topup', store_id: 's1' })
    expect(quickFormToInput({ ...base, kind: 'transfer', toStoreId: 's2' }, rub)).toMatchObject({
      type: 'transfer',
      from: { store: 's1' },
      to: { store: 's2' },
      common: { categories: [] },
    })
  })
})

describe('quickFormToInput contacts', () => {
  it('writes a contact side of a transfer', () => {
    const form = { ...emptyQuickForm('transfer', 's1'), amount: '10', toContactId: 'c1' }
    expect(quickFormToInput(form, rub)).toMatchObject({
      from: { store: 's1' },
      to: { contact: { contact_id: 'c1', account_id: null } },
    })
  })
})

describe('nextInSeries', () => {
  it('keeps everything but the amount', () => {
    const form = {
      ...emptyQuickForm('payment', 's1'),
      amount: '10',
      categories: ['food'],
      timestamp: '2026-01-01T10:00',
    }
    expect(nextInSeries(form)).toEqual({ ...form, amount: '' })
  })
})

describe('quickFormToInput counterparty and note', () => {
  it('carries the contact and the trimmed note of an expense', () => {
    const form = {
      ...emptyQuickForm('payment', 'a'),
      categories: ['food'],
      amount: '5',
      contactId: 'c1',
      note: ' lunch ',
    }
    const input = quickFormToInput(form, rub)
    expect(input.common.contact_id).toBe('c1')
    expect(input.common.comment).toBe('lunch')
  })

  it('sends no contact when none is picked', () => {
    expect(quickFormToInput({ ...emptyQuickForm('payment', 'a'), amount: '5' }, rub).common.contact_id).toBeNull()
  })
})

describe('quickFormToInput for an exchange', () => {
  it("gives from the first wallet and gets in the second wallet's asset", () => {
    const usd: AssetRef = { ...rub, symbol: 'USD', name: 'USD', quote: 'USD' }
    const form = { ...emptyQuickForm('convert', 'a'), toStoreId: 'b', amount: '100', toAmount: '92' }
    const input = quickFormToInput(form, rub, usd)
    if (input.type !== 'convert') throw new Error('not an exchange')
    expect(input.from).toMatchObject({ account: { store: 'a' }, amount: '100', asset: { symbol: 'RUB' } })
    expect(input.to).toMatchObject({ account: { store: 'b' }, amount: '92', asset: { symbol: 'USD' } })
  })

  // Q80, Q81: «Через кого» is the exchange's contact; the user's own rate is kept, the market one is not stored.
  it('carries «Через кого» and the own rate; the market rate stays unstored', () => {
    const form = {
      ...emptyQuickForm('convert', 'a'),
      toStoreId: 'b',
      amount: '45000',
      toAmount: '480',
      contactId: 'bybit',
      rate: '93.75',
    }
    const input = quickFormToInput(form, rub, rub)
    if (input.type !== 'convert') throw new Error('not an exchange')
    expect(input.common.contact_id).toBe('bybit')
    expect(input.rate_override).toBe('93.75')
    const market = quickFormToInput({ ...form, rate: '' }, rub, rub)
    expect(market.type === 'convert' && market.rate_override).toBeNull()
  })
})

describe('the currency of a wallet that takes any fiat', () => {
  it('is carried by every kind on the wallet it was picked on', () => {
    const form = { ...emptyQuickForm('payment', 'cash'), assetCode: 'USD', toAssetCode: 'THB' }
    expect(quickAssetCode(form)).toBe('USD')
    expect(quickAssetCode({ ...form, kind: 'topup' })).toBe('USD')
    expect(quickAssetCode({ ...form, kind: 'transfer' })).toBe('USD')
    expect(quickAssetCode({ ...form, kind: 'convert' })).toBe('USD')
  })

  it('names the destination currency only for two wallets', () => {
    const form = { ...emptyQuickForm('transfer', 'card'), toStoreId: 'bank', toAssetCode: 'THB' }
    expect(quickToAssetCode(form)).toBe('THB')
    expect(quickToAssetCode({ ...form, kind: 'convert' })).toBe('THB')
    expect(quickToAssetCode({ ...form, kind: 'payment' })).toBe('')
  })

  it('follows a transfer from a contact to the destination wallet', () => {
    const form = {
      ...emptyQuickForm('transfer'),
      fromContactId: 'kolya',
      toStoreId: 'bank',
      assetCode: 'RUB',
      toAssetCode: 'THB',
    }
    expect(quickAssetStoreId(form)).toBe('bank')
    expect(quickAssetCode(form)).toBe('THB')
  })

  it('writes a picked baht as a fiat asset, the only kind the core books on a bank', () => {
    const form = { ...emptyQuickForm('payment', 'bank'), amount: '350', categories: ['food'] }
    const input = quickFormToInput(form, fiatRef('THB'))
    if (input.type !== 'payment') throw new Error('not an expense')
    expect(input.asset).toMatchObject({ symbol: 'THB', chain: 'fiat' })
  })

  it('starts blank (the wallet’s own asset) and survives a series', () => {
    expect(emptyQuickForm('payment', 'cash').assetCode).toBe('')
    expect(nextInSeries({ ...emptyQuickForm('payment', 'cash'), assetCode: 'EUR', amount: '5' }).assetCode).toBe('EUR')
  })
})

describe('the moment saved', () => {
  afterEach(() => vi.useRealTimers())
  const rub = fiatRef('RUB')
  const form = (timestamp: string) => ({
    ...emptyQuickForm('payment', 's1'),
    amount: '10',
    categories: ['food'],
    timestamp,
  })

  it('left on the current minute, it is the exact moment, so a new operation stands above one of the same minute', () => {
    vi.useFakeTimers({ now: new Date('2026-11-29T10:14:37.123Z') })
    const now = toLocalInput(new Date().toISOString())
    expect(quickFormToInput(form(now), rub).common.timestamp).toBe('2026-11-29T10:14:37.123Z')
  })

  it('a minute the user picked is saved as that minute', () => {
    vi.useFakeTimers({ now: new Date('2026-11-29T10:14:37.123Z') })
    const picked = toLocalInput('2026-11-20T08:00:00.000Z')
    expect(quickFormToInput(form(picked), rub).common.timestamp).toBe('2026-11-20T08:00:00.000Z')
  })
})

describe('a payment entered by its price in another currency (card-fx D2, D3)', () => {
  const foreign = {
    ...emptyQuickForm('payment', 'card'),
    amount: '1200',
    priceCode: 'thb',
    charged: '36.8',
    categories: ['food'],
  }
  const usdt: AssetRef = { ...rub, symbol: 'USDT', name: 'USDT', quote: 'USD' }

  it('writes the charge as the amount and the price as the receipt', () => {
    const input = quickFormToInput({ ...foreign, chargedOwn: true }, usdt)
    expect(input).toMatchObject({ type: 'payment', amount: '36.8' })
    expect(input.common.receipt).toEqual({ amount: '1200', currency: 'thb' })
  })

  it('flags the receipt an estimate while the charge is the untouched proposal', () => {
    expect(quickFormToInput(foreign, usdt).common.receipt).toEqual({ amount: '1200', currency: 'thb', estimated: true })
  })

  it('writes no receipt for a payment in the account asset, nor for another kind', () => {
    expect(quickFormToInput({ ...foreign, priceCode: '', amount: '36.8' }, usdt).common.receipt).toBeUndefined()
    expect(quickFormToInput({ ...foreign, kind: 'topup' }, usdt).common.receipt).toBeUndefined()
  })

  it('wants the charge: required, positive, and only while the amount is a price', () => {
    expect(quickErrors({ ...foreign, charged: '' }).charged).toBeTruthy()
    expect(quickErrors({ ...foreign, charged: '0' }).charged).toBeTruthy()
    expect(quickErrors(foreign).charged).toBeNull()
    expect(quickErrors({ ...foreign, priceCode: '', charged: '' }).charged).toBeNull()
  })

  it('starts the next of a series blank, the price currency kept and the charge back on the proposal', () => {
    expect(nextInSeries({ ...foreign, chargedOwn: true })).toMatchObject({
      amount: '',
      charged: '',
      chargedOwn: false,
      priceCode: 'thb',
    })
  })
})
