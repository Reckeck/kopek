import { describe, expect, it } from 'vitest'

import { revertInput } from './revert-input'

const RUB = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: null, contract: null, quote: 'usd' } as AssetRef
const RUB_IDENT = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: null, contract: null }
const meta = {
  id: 'tx-1',
  timestamp: '2026-11-17T19:14:37Z',
  comment: 'Такси',
  categories: ['taxi'],
  flow_id: null,
  contact_id: null,
  origin: 'manual',
  spread: { months: 3 },
} as unknown as TxMeta
const details = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null } as KindDetails
const price = { price_usd: '0.011', price_base: '1', price_base_currency: 'rub', fx_override: null } as PriceStamp

describe('revertInput', () => {
  it('carries what was bought back, or an update would clear it (purchase-items)', () => {
    const items = [{ title: 'Рис', price: '800' }]
    const tx = {
      payment: {
        meta: { ...meta, items },
        store_id: 'card',
        asset: RUB,
        amount: '900',
        fee: null,
        to: null,
        details,
        price,
      },
    } as unknown as Transaction
    expect(revertInput(tx, null)?.common.items).toEqual(items)
  })

  it('writes an expense back with its moment, price stamp, fee and property', () => {
    const tx = {
      payment: {
        meta,
        store_id: 'card',
        asset: RUB,
        amount: '900',
        fee: { asset: RUB, amount: '10', price },
        to: { raw: 'Яндекс Go' },
        details,
        price,
      },
    } as unknown as Transaction
    expect(revertInput(tx, 'flat')).toEqual({
      type: 'payment',
      common: {
        timestamp: '2026-11-17T19:14:37Z',
        comment: 'Такси',
        categories: ['taxi'],
        flow_id: null,
        contact_id: null,
        price_usd: '0.011',
        fx_override: null,
        price: '1',
        price_currency: 'rub',
        property_id: 'flat',
        spread: { months: 3 },
        tax: {},
      },
      store_id: 'card',
      asset: RUB_IDENT,
      amount: '900',
      fee: { asset: RUB_IDENT, amount: '10' },
      to: { raw: 'Яндекс Go' },
      details,
    })
  })

  it('keeps the sides of a transfer and of an exchange', () => {
    const transfer = {
      transfer: {
        meta,
        from: { store: 'card' },
        to: { store: 'cash' },
        asset: RUB,
        amount: '500',
        fee: null,
        network: null,
        tx_hash: null,
        debt: null,
        price,
      },
    } as unknown as Transaction
    expect(revertInput(transfer, null)).toMatchObject({ type: 'transfer', from: { store: 'card' }, amount: '500' })
    expect(revertInput(transfer, null)?.common).not.toHaveProperty('property_id')
    const convert = {
      convert: {
        meta,
        from: { account: { store: 'card' }, asset: RUB, amount: '100', price },
        to: { account: { store: 'usd' }, asset: { ...RUB, symbol: 'USD' }, amount: '1', price },
        fee: null,
        rate_override: null,
      },
    } as unknown as Transaction
    expect(revertInput(convert, null)).toMatchObject({
      type: 'convert',
      from: { account: { store: 'card' }, asset: RUB_IDENT, amount: '100' },
      to: { amount: '1' },
    })
  })

  it('has nothing for a kind the quick form does not edit', () => {
    expect(
      revertInput({ adjustment: { meta, store_id: 'card', lines: [] } } as unknown as Transaction, null),
    ).toBeNull()
  })

  it('writes the tax side back, an empty one when there was none (ADR 07)', () => {
    const tax = { income_kind: 'activity' } as TxTax
    const income = (taxSide?: TxTax) =>
      ({
        topup: {
          meta: { ...meta, ...(taxSide ? { tax: taxSide } : {}) },
          store_id: 'card',
          asset: RUB,
          amount: '900',
          fee: null,
          from: null,
          details,
          price: null,
        },
      }) as unknown as Transaction
    expect(revertInput(income(tax), null)?.common.tax).toEqual(tax)
    expect(revertInput(income(), null)?.common.tax).toEqual({})
  })

  it('carries the receipt amount of an expense so a write-back does not clear it', () => {
    const tx = {
      payment: {
        meta: { ...meta, receipt: { amount: '1200', currency: 'thb' } },
        store_id: 'card',
        asset: RUB,
        amount: '900',
        fee: null,
        to: null,
        details,
        price,
      },
    } as unknown as Transaction
    expect(revertInput(tx, null)?.common.receipt).toEqual({ amount: '1200', currency: 'thb' })
  })

  it('carries an estimated receipt as it was, flag included', () => {
    const tx = {
      payment: {
        meta: { ...meta, receipt: { amount: '1200', currency: 'thb', estimated: true } },
        store_id: 'card',
        asset: RUB,
        amount: '900',
        fee: null,
        to: null,
        details,
        price,
      },
    } as unknown as Transaction
    expect(revertInput(tx, null)?.common.receipt).toEqual({ amount: '1200', currency: 'thb', estimated: true })
  })
})
