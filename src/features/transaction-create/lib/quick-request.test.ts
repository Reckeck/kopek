import { describe, expect, it } from 'vitest'

import { editedInput, repeatedTax, txEditRequest, txQuickRequest, txRepeatRequest } from './quick-request'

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

  // Owner, 29.11: «бери все данные из операции» — everything but the date, its wallets kept, saved as a new one.
  it('a repeat carries everything of the operation, its date too', () => {
    const request = txRepeatRequest(payment())
    expect(request?.timestamp).toBe('2026-11-17T19:14:37Z')
    expect(request?.edit).toBeUndefined()
    expect(request).toMatchObject({ repeat: true, asset: RUB, categories: ['taxi'], note: 'Домой из аэропорта' })
  })

  it('an edit and a repeat carry what was bought (purchase-items W1.6)', () => {
    const items = [{ title: 'Рис', price: '800' }]
    expect(txEditRequest(payment({}, { items }))?.items).toEqual(items)
    expect(txRepeatRequest(payment({}, { items }))?.items).toEqual(items)
    expect(txQuickRequest(payment())?.items).toEqual([])
  })

  it('a repeat starts in the operation’s own currency (Q72) and keeps a coin too', () => {
    const baht = { ...RUB, symbol: 'THB', chain: 'fiat' } as AssetRef
    expect(txRepeatRequest(payment({ asset: baht }))).toMatchObject({ assetCode: 'THB', toAssetCode: '' })
    expect(txRepeatRequest(payment({ asset: USDT }))).toMatchObject({ assetCode: '', asset: USDT })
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

// Q80 «Через кого» and Q81 the own rate of an exchange: carried by «Изменить» and «Повторить».
describe('an exchange through a contact, at its own rate', () => {
  const exchange = (rate: string | null) =>
    ({
      convert: {
        meta: meta({ categories: [], contact_id: 'bybit-p2p' }),
        from: { account: { store: 'card' }, asset: RUB, amount: '45000', price: null },
        to: { account: { store: 'bybit' }, asset: USDT, amount: '480', price: null },
        fee: null,
        rate_override: rate,
      },
    }) as unknown as Transaction

  it('the request carries the contact and the own rate', () => {
    expect(txQuickRequest(exchange('93.75'))).toMatchObject({ kind: 'convert', contactId: 'bybit-p2p', rate: '93.75' })
  })

  it('a repeat keeps the contact, and the rate only when it was set', () => {
    expect(txRepeatRequest(exchange('93.75'))).toMatchObject({ contactId: 'bybit-p2p', rate: '93.75', repeat: true })
    expect(txRepeatRequest(exchange(null))).toMatchObject({ contactId: 'bybit-p2p', rate: '' })
  })

  it('an edit saves the rate the form has, not the stored one', () => {
    const input = (rate: string | null) =>
      ({
        type: 'convert',
        common: { timestamp: null, comment: '', categories: [], flow_id: null, contact_id: 'bybit-p2p' },
        from: { account: { store: 'card' }, asset: RUB, amount: '45000' },
        to: { account: { store: 'bybit' }, asset: USDT, amount: '480' },
        fee: null,
        rate_override: rate,
      }) as unknown as TransactionInput
    const reset = editedInput(input(null), exchange('93.75'))
    expect(reset.type === 'convert' && reset.rate_override).toBeNull()
    const own = editedInput(input('94'), exchange(null))
    expect(own.type === 'convert' && own.rate_override).toBe('94')
  })
})

describe('the tax side (ADR 07)', () => {
  const tax = {
    business: true,
    income_kind: 'activity',
    document_id: 'doc',
    payment: { kind: 'usn_advance', year: 2026, part: 3 },
  } as TxTax
  it('an edit carries it; a repeat keeps its nature, not the document or the payment tag', () => {
    expect(txEditRequest(payment({}, { tax }))?.tax).toEqual(tax)
    expect(txRepeatRequest(payment({}, { tax }))?.tax).toEqual({ business: true, income_kind: 'activity' })
    expect(repeatedTax({ document_id: 'doc' })).toBeNull()
    expect(txQuickRequest(payment())?.tax).toBeNull()
  })
})
