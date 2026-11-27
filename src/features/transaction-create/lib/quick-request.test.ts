import { describe, expect, it } from 'vitest'

import { editedInput, txEditRequest, txQuickRequest, txRepeatRequest } from './quick-request'

const RUB = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: null, contract: null } as unknown as AssetRef
const USDT = { symbol: 'USDT', name: 'Tether', coingecko_id: null, chain: null, contract: null } as unknown as AssetRef
const meta = (extra: Partial<TxMeta> = {}) =>
  ({
    id: 'tx-1',
    timestamp: '2026-11-17T19:14:37Z',
    comment: 'Домой из аэропорта',
    categories: ['taxi'],
    flow_id: null,
    contact_id: null,
    origin: 'manual',
    ...extra,
  }) as TxMeta
const details = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } as KindDetails

const payment = (extra: Record<string, unknown> = {}, metaExtra: Partial<TxMeta> = {}) =>
  ({
    payment: {
      meta: meta(metaExtra),
      store_id: 'card',
      asset: RUB,
      amount: '890',
      fee: null,
      to: { raw: 'Яндекс Go' },
      details,
      price: null,
      ...extra,
    },
  }) as unknown as Transaction

describe('txQuickRequest', () => {
  it('fills a spending: wallet, sum, category, payee, note, its own asset', () => {
    expect(txQuickRequest(payment())).toMatchObject({
      kind: 'payment',
      storeId: 'card',
      amount: '890',
      categories: ['taxi'],
      payee: 'Яндекс Go',
      note: 'Домой из аэропорта',
      asset: RUB,
      fee: '',
    })
  })

  it('refuses what the form cannot say: a fee in another asset, a contact account, a cash breakdown', () => {
    expect(txQuickRequest(payment({ fee: { asset: USDT, amount: '1', price: null } }))).toBeNull()
    expect(txQuickRequest(payment({ to: { contact: { contact_id: 'c1', account_id: 'a1' } } }))).toBeNull()
    expect(txQuickRequest(payment({ details: { ...details, cash_breakdown: [] } }))).toBeNull()
  })

  it('fills a transfer to a contact as a loan', () => {
    const tx = {
      transfer: {
        meta: meta({ categories: [] }),
        from: { store: 'card' },
        to: { contact: { contact_id: 'oleg', account_id: null } },
        asset: RUB,
        amount: '5000',
        fee: null,
        network: null,
        tx_hash: null,
        debt: 'lend',
        price: null,
      },
    } as unknown as Transaction
    expect(txQuickRequest(tx)).toMatchObject({
      kind: 'transfer',
      storeId: 'card',
      toContactId: 'oleg',
      amount: '5000',
      asDebt: true,
    })
  })

  it('fills an exchange with both sums and assets', () => {
    const tx = {
      convert: {
        meta: meta({ categories: [] }),
        from: { account: { store: 'card' }, asset: RUB, amount: '45000', price: null },
        to: { account: { store: 'bybit' }, asset: USDT, amount: '480', price: null },
        fee: null,
        rate_override: null,
      },
    } as unknown as Transaction
    expect(txQuickRequest(tx)).toMatchObject({
      kind: 'convert',
      storeId: 'card',
      toStoreId: 'bybit',
      amount: '45000',
      toAmount: '480',
      toAsset: USDT,
    })
  })

  it('has nothing for a trade', () => {
    expect(txQuickRequest({ trade_spot: { meta: meta() } } as unknown as Transaction)).toBeNull()
  })
})

describe('several categories', () => {
  it('carries every subcategory of the operation', () => {
    expect(txQuickRequest(payment({}, { categories: ['water', 'bread'] }))?.categories).toEqual(['water', 'bread'])
  })
})

describe('edit and repeat', () => {
  it('an edit carries the operation and its moment; an imported one is not edited', () => {
    expect(txEditRequest(payment())).toMatchObject({ edit: payment(), timestamp: '2026-11-17T19:14:37Z' })
    expect(txEditRequest(payment({}, { origin: { import: { exec_id: 'e1' } } } as Partial<TxMeta>))).toBeNull()
  })

  it('a repeat is dated now and takes the wallets’ assets', () => {
    const request = txRepeatRequest(payment())
    expect(request?.timestamp).toBeUndefined()
    expect(request?.asset).toBeUndefined()
    expect(request?.edit).toBeUndefined()
  })
})

describe('editedInput', () => {
  const input = (timestamp: string) =>
    ({
      type: 'payment',
      common: {
        timestamp,
        comment: 'x',
        categories: ['taxi'],
        flow_id: null,
        contact_id: null,
        price_usd: null,
        fx_override: null,
        price: null,
        price_currency: null,
      },
      store_id: 'card',
      asset: RUB,
      amount: '900',
      fee: null,
      to: null,
      details,
    }) as unknown as TransactionInput

  it('keeps the seconds of a minute left alone, and the flow and income month the form has no field for', () => {
    const base = payment({ details: { ...details, for_month: '2026-10' } }, { flow_id: 'f1' })
    const kept = editedInput(input('2026-11-17T19:14:00.000Z'), base)
    expect(kept.common.timestamp).toBe('2026-11-17T19:14:37Z')
    expect(kept.common.flow_id).toBe('f1')
    expect(kept.type === 'payment' && kept.details.for_month).toBe('2026-10')
  })

  it('takes a new moment', () => {
    expect(editedInput(input('2026-11-18T08:00:00.000Z'), payment()).common.timestamp).toBe('2026-11-18T08:00:00.000Z')
  })
})
