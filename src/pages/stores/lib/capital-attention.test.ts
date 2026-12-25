import { describe, expect, it } from 'vitest'

import {
  attentionList,
  cryptoRiskItems,
  looseDepositItems,
  needsRates,
  ratesOld,
  staleValuations,
  syncProblems,
  unpricedAccounts,
  type AttentionItem,
} from './capital-attention'

const NOW = Date.parse('2026-11-27T12:00:00Z')
const balance = (symbol: string, quantity: string, value: string) =>
  ({ asset: { symbol }, quantity, value_base: value }) as AssetBalance
const node = (name: string, kind: StoreKind, extra: Partial<StoreTreeNode> = {}) =>
  ({
    store: { id: name, name, kind, purpose: 'everyday', archived: false },
    subtree_base: '100',
    children: [],
    balances: [],
    last_tx_at: null,
    ...extra,
  }) as unknown as StoreTreeNode

describe('staleValuations', () => {
  it('lists property not revalued for half a year or never', () => {
    const items = staleValuations(
      [
        node('Flat', 'property', { last_tx_at: '2026-03-01T00:00:00Z' }),
        node('Car', 'property', { last_tx_at: '2026-10-01T00:00:00Z' }),
        node('Dacha', 'property'),
        node('Card', 'bank'),
      ],
      NOW,
    )
    expect(items).toEqual([
      { kind: 'stale', storeId: 'Flat', name: 'Flat', months: 8 },
      { kind: 'stale', storeId: 'Dacha', name: 'Dacha', months: null },
    ])
  })
})

describe('unpricedAccounts', () => {
  it('lists an account holding something with no value', () => {
    const items = unpricedAccounts([
      node('Ledger', 'crypto', { balances: [balance('PEPE', '10', '0'), balance('BTC', '1', '50000')] }),
    ])
    expect(items).toEqual([{ kind: 'unknown', storeId: 'Ledger', name: 'Ledger', assets: ['PEPE'] }])
  })
})

describe('ratesOld / needsRates', () => {
  it('warns only when something needs rates and they are two days old or missing', () => {
    expect(ratesOld('2026-11-27T10:00:00Z', true, NOW)).toEqual([])
    expect(ratesOld('2026-11-20T10:00:00Z', true, NOW)).toEqual([{ kind: 'rates', asOf: '2026-11-20T10:00:00Z' }])
    expect(ratesOld(null, true, NOW)).toEqual([{ kind: 'rates', asOf: null }])
    expect(ratesOld(null, false, NOW)).toEqual([])
    expect(ratesOld(undefined, true, NOW)).toEqual([])
  })

  it('needs rates for anything besides the base currency', () => {
    expect(needsRates([node('Card', 'bank', { balances: [balance('USD', '5', '5')] })], 'usd')).toBe(false)
    expect(needsRates([node('Card', 'bank', { balances: [balance('EUR', '5', '5')] })], 'usd')).toBe(true)
  })
})

describe('syncProblems', () => {
  const account = { id: 'a1', name: 'Ledger', store_id: 's1', archived: false } as CryptoAccountView
  const status = (state: CryptoSyncState, lastOk: string | null, consent: boolean | null = true) =>
    ({
      consent,
      accounts: [{ account_id: 'a1', state, last_ok_at: lastOk, error: state === 'failed' ? 'NETWORK' : null }],
    }) as CryptoSyncStatus

  it('lists a failed read and a never-read address while reading is allowed', () => {
    expect(syncProblems([account], status('failed', null))).toEqual([
      { kind: 'syncFailed', storeId: 's1', name: 'Ledger', error: 'NETWORK' },
    ])
    expect(syncProblems([account], status('done', null))).toEqual([
      { kind: 'unknown', storeId: 's1', name: 'Ledger', assets: [] },
    ])
    expect(syncProblems([account], status('done', null, null))).toEqual([])
    expect(syncProblems([account], status('done', '2026-11-27T00:00:00Z'))).toEqual([])
  })
})

describe('attentionList', () => {
  it('keeps one line per account, a failed read first', () => {
    const list = attentionList([
      { kind: 'unknown', storeId: 's1', name: 'Ledger', assets: [] },
      { kind: 'rates', asOf: null },
      { kind: 'syncFailed', storeId: 's1', name: 'Ledger', error: null },
    ])
    expect(list.map((item) => item.kind)).toEqual(['syncFailed', 'rates'])
  })
})

describe('looseDepositItems', () => {
  it('lists the top-level savings accounts kept outside a bank, each on its own row', () => {
    const savings = (name: string, extra: Partial<StoreTreeNode> = {}) => {
      const made = node(name, 'bank', extra)
      return { ...made, store: { ...made.store, purpose: 'savings', currency: 'RUB' } } as StoreTreeNode
    }
    const items = looseDepositItems([
      savings('Old deposit'),
      node('Card', 'bank'),
      savings('Bank', { children: [node('Sub', 'bank')] }),
    ])
    expect(items).toEqual([{ kind: 'looseDeposit', storeId: 'Old deposit', name: 'Old deposit', currency: 'RUB' }])
    const stale: AttentionItem = { kind: 'stale', storeId: 'Old deposit', name: 'Old deposit', months: null }
    expect(attentionList([...items, stale]).map((item) => item.kind)).toEqual(['stale', 'looseDeposit'])
  })
})

describe('cryptoRiskItems', () => {
  const finding = (severity: CryptoRiskSeverity) => ({ severity }) as CryptoRiskFindingView
  const view = (...findings: CryptoRiskFindingView[]) => ({ findings, checks: [], dismissed: 0 }) as CryptoRisksView

  it('is one row with the count and the dangerous ones, and nothing when there is no finding', () => {
    expect(cryptoRiskItems(view(finding('danger'), finding('info'), finding('warning')))).toEqual([
      { kind: 'cryptoRisks', count: 3, danger: 1 },
    ])
    expect(cryptoRiskItems(view())).toEqual([])
    expect(cryptoRiskItems(undefined)).toEqual([])
  })

  it('comes after a failed read and before the unknown balances', () => {
    const list = attentionList([
      { kind: 'rates', asOf: null },
      { kind: 'unknown', storeId: 's2', name: 'Cold', assets: [] },
      { kind: 'cryptoRisks', count: 1, danger: 0 },
      { kind: 'syncFailed', storeId: 's1', name: 'Ledger', error: null },
    ])
    expect(list.map((item) => item.kind)).toEqual(['syncFailed', 'cryptoRisks', 'unknown', 'rates'])
  })
})
