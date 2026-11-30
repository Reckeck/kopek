import { describe, expect, it } from 'vitest'

import { managerView } from './manager-view'

const node = (store: Partial<Store> & { id: string; name: string }, children: StoreTreeNode[] = []) =>
  ({ store, children }) as unknown as StoreTreeNode
const item = (id: string, patch: Partial<MineItem> = {}) =>
  ({
    id,
    name: id,
    kind: 'repeat',
    active: true,
    from_store: null,
    to_store: null,
    next_at: null,
    ...patch,
  }) as MineItem
const utility = (id: string, storeId: string) =>
  ({
    id,
    name: id,
    active: true,
    kind: { static: { amount: '500' } },
    currency: 'rub',
    property_id: 'flat',
    store_id: storeId,
    category: 'utilities',
  }) as UtilityItem

const roots = [
  node({ id: 'card', name: 'Карта RUB' }, [
    node({ id: 'jar', name: 'Копилка', deposit: { auto_accrue: true } as DepositTerms }),
  ]),
  node({ id: 'cash', name: 'Наличные' }),
  node({ id: 'flat', name: 'Квартира', property: { utilities_pay_day: 10 } as PropertyInfo }),
]
const items = [
  item('salary', { to_store: 'card' }),
  item('advance', { to_store: 'jar' }),
  item('move', { from_store: 'cash', to_store: 'card' }),
  item('cash-out', { from_store: 'cash' }),
  item('remind', { kind: 'reminder' }),
  item('split', { kind: 'scheme', stores: ['jar'] }),
]
const view = (account: string, hand: string[] = []) =>
  managerView({
    items,
    roots,
    utilities: [utility('water', 'card'), utility('gas', 'cash')],
    account,
    handSchemes: new Set(hand),
  })

describe('managerView', () => {
  it('keeps an account’s own automations, its sub-accounts’ and the transfers that touch it, by group', () => {
    const groups = view('card').groups.map((group) => [group.id, group.rows.map((row) => [row.item.id, row.via])])
    expect(groups).toEqual([
      [
        'money',
        [
          ['salary', null],
          ['advance', 'Копилка'],
          ['move', null],
        ],
      ],
      ['event', [['split', 'Копилка']]],
    ])
  })

  it('adds what the app does for that account: the sub-account’s interest and the bills paid from it', () => {
    expect(view('card').standing).toEqual([
      { kind: 'interest', storeId: 'jar', via: 'Копилка', day: 1 },
      { kind: 'utility', propertyId: 'flat', property: 'Квартира', via: null, day: 10 },
    ])
    expect(view('card').count).toBe(6)
  })

  it('leaves out another account’s automations and its standing lines', () => {
    const cash = view('cash')
    expect(cash.groups.flatMap((group) => group.rows.map((row) => row.item.id))).toEqual(['move', 'cash-out'])
    expect(cash.standing.map((line) => line.kind)).toEqual(['utility'])
  })

  it('shows everything without an account, a hand-built scheme under «Продвинутые»', () => {
    const all = view('', ['split'])
    expect(all.groups.map((group) => group.id)).toEqual(['money', 'notify', 'advanced'])
    expect(all.count).toBe(items.length + 2)
  })
})
