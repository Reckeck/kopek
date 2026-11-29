import { describe, expect, it } from 'vitest'

import { accountAutomations } from './account-automations'

const node = (id: string, name: string, children: StoreTreeNode[] = []) =>
  ({ store: { id, name }, children }) as unknown as StoreTreeNode
const item = (id: string, from: string | null, to: string | null) =>
  ({ id, name: id, kind: 'repeat', from_store: from, to_store: to }) as MineItem

const roots = [node('bank', 'Банк', [node('card', 'Карта', [node('save', 'Копилка')])]), node('cash', 'Наличные')]

describe('accountAutomations', () => {
  it('takes an automation whose money leaves the account itself', () => {
    expect(accountAutomations([item('rent', 'bank', null)], roots, 'bank')).toEqual([
      { item: item('rent', 'bank', null), via: null },
    ])
  })

  it('takes one of a sub-account at any depth, named by that sub-account', () => {
    const rows = accountAutomations([item('coffee', 'card', null), item('jar', null, 'save')], roots, 'bank')
    expect(rows.map((row) => [row.item.id, row.via])).toEqual([
      ['coffee', 'Карта'],
      ['jar', 'Копилка'],
    ])
  })

  it('takes a transfer that only arrives to the account', () => {
    expect(accountAutomations([item('salary', 'cash', 'bank')], roots, 'bank').map((row) => row.via)).toEqual([null])
  })

  it('names the account itself when the money moves between it and its sub-account', () => {
    expect(accountAutomations([item('move', 'card', 'bank')], roots, 'bank').map((row) => row.via)).toEqual([null])
  })

  it('leaves out what touches no account of it: another account, a parent, a reminder', () => {
    const items = [item('cash', 'cash', null), item('parent', 'bank', null), item('remind', null, null)]
    expect(accountAutomations(items, roots, 'card').map((row) => row.item.id)).toEqual([])
    expect(accountAutomations(items, roots, 'missing')).toEqual([])
  })

  it('takes a scheme by every account it names in `stores`: a distribution target, a watched account (Q113)', () => {
    const split = { ...item('split', null, null), kind: 'scheme', stores: ['cash', 'save'] } as MineItem
    expect(accountAutomations([split], roots, 'bank').map((row) => [row.item.id, row.via])).toEqual([
      ['split', 'Копилка'],
    ])
    expect(accountAutomations([split], roots, 'cash').map((row) => row.via)).toEqual([null])
  })

  it('reads `stores` before the two sides when the list has them', () => {
    const moved = { ...item('moved', 'bank', null), stores: ['cash'] } as MineItem
    expect(accountAutomations([moved], roots, 'cash').map((row) => row.item.id)).toEqual(['moved'])
  })
})
