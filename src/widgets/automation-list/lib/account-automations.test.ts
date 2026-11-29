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
})
