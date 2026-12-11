import { describe, expect, it } from 'vitest'

import { accountLines, conversionNotes, headlineOf, isGain, orderedCurrencies } from './conversion-figures'

const total = (patch: Partial<ConversionTotal> = {}): ConversionTotal => ({
  currency: 'usd',
  measured: 2,
  estimated: 0,
  no_rate: 0,
  unconverted: 0,
  loss: '10',
  cashback: '4',
  net_loss: '6',
  cashback_apart: '0',
  cashback_unrated: 0,
  ...patch,
})
const currency = (code: string, patch: Partial<ConversionCurrency> = {}): ConversionCurrency => ({
  currency: code,
  operations: 2,
  spent: '2400',
  measured_spent: '2400',
  charged: '2450',
  loss: '50',
  cashback: '20',
  net_loss: '30',
  cashback_apart: '0',
  cashback_unrated: 0,
  estimated: 0,
  no_rate: 0,
  ...patch,
})
const operation = (id: string, store: string, patch: Partial<ConversionOperation> = {}): ConversionOperation => ({
  tx_id: id,
  store_id: store,
  timestamp: '2026-11-05T10:00:00Z',
  price: '1200',
  price_currency: 'thb',
  paid_asset: 'usdt',
  charged: '36',
  status: 'measured',
  loss: '25',
  loss_percent: '2.1',
  cashback: '10',
  net_loss: '15',
  cashback_unrated: 0,
  ...patch,
})
const report = (patch: Partial<ConversionReport> = {}): ConversionReport => ({
  total: total(),
  currencies: [currency('thb')],
  by_account: [],
  operations: [],
  ...patch,
})

describe('headline', () => {
  it('is in the price currency when there is one', () => {
    expect(headlineOf(report())).toEqual({ currency: 'thb', loss: '50', cashback: '20', net: '30' })
  })

  it('is the base total when prices differ', () => {
    const several = report({ currencies: [currency('eur'), currency('thb')] })
    expect(headlineOf(several)).toEqual({ currency: 'usd', loss: '10', cashback: '4', net: '6' })
  })

  it('is empty while nothing is measured', () => {
    expect(headlineOf(report({ total: total({ measured: 0 }) }))).toBeNull()
  })

  it('knows a gain by the minus', () => {
    expect(isGain('-0.5')).toBe(true)
    expect(isGain('0')).toBe(false)
    expect(isGain('3')).toBe(false)
  })
})

describe('accounts', () => {
  it('sums the operations in the price currency when it is one, dearest first', () => {
    const lines = accountLines(
      report({
        operations: [
          operation('a', 's1'),
          operation('b', 's2', { net_loss: '40', loss: '50', cashback: '10' }),
          operation('c', 's1', { net_loss: '5', loss: '5', cashback: '0' }),
          operation('d', 's1', { status: 'estimated', loss: undefined, net_loss: undefined }),
        ],
      }),
    )
    expect(lines).toEqual([
      { storeId: 's2', currency: 'thb', loss: '50', cashback: '10', net: '40' },
      { storeId: 's1', currency: 'thb', loss: '30', cashback: '10', net: '20' },
    ])
  })

  it('takes the report base figures when prices differ', () => {
    const lines = accountLines(
      report({
        currencies: [currency('eur'), currency('thb')],
        by_account: [
          {
            store_id: 's1',
            measured: 1,
            estimated: 0,
            no_rate: 0,
            loss: '2',
            cashback: '1',
            net_loss: '1',
            cashback_apart: '0',
            cashback_unrated: 0,
          },
          {
            store_id: 's2',
            measured: 1,
            estimated: 0,
            no_rate: 0,
            loss: '9',
            cashback: '1',
            net_loss: '8',
            cashback_apart: '0',
            cashback_unrated: 0,
          },
        ],
      }),
    )
    expect(lines.map((line) => [line.storeId, line.currency, line.net])).toEqual([
      ['s2', 'usd', '8'],
      ['s1', 'usd', '1'],
    ])
  })
})

describe('notes', () => {
  it('says nothing when everything is counted', () => {
    expect(conversionNotes(report())).toEqual([])
  })

  it('names each thing left out, in the price currency when it is one', () => {
    const notes = conversionNotes(
      report({
        total: total({ estimated: 2, no_rate: 1, cashback_unrated: 3, cashback_apart: '1.5' }),
        currencies: [currency('thb', { cashback_apart: '50' })],
      }),
    )
    expect(notes).toEqual([
      { kind: 'estimated', count: 2 },
      { kind: 'noRate', count: 1 },
      { kind: 'apart', amount: '50', currency: 'thb' },
      { kind: 'unrated', count: 3 },
    ])
  })

  it('counts payments without a rate to the base only when prices differ', () => {
    const several = report({
      total: total({ unconverted: 2, cashback_apart: '1.5' }),
      currencies: [currency('eur'), currency('thb')],
    })
    expect(conversionNotes(several)).toEqual([
      { kind: 'apart', amount: '1.5', currency: 'usd' },
      { kind: 'unconverted', count: 2, currency: 'usd' },
    ])
    expect(conversionNotes(report({ total: total({ unconverted: 2 }) }))).toEqual([])
  })
})

describe('orderedCurrencies', () => {
  it('puts the most paid in first and a currency with nothing measured last', () => {
    const unmeasured = currency('aud', { operations: 9, loss_percent: undefined })
    const euro = currency('eur', { operations: 1, loss_percent: '1.9' })
    const baht = currency('thb', { operations: 3, loss_percent: '4.8' })
    expect(orderedCurrencies([unmeasured, euro, baht]).map((entry) => entry.currency)).toEqual(['thb', 'eur', 'aud'])
  })
})
