import { describe, expect, it } from 'vitest'

import type { WalletRow } from './wallet-option'
import { highlightParts, visibleItems, type WalletEntry, walletTreeGroups } from './wallet-tree'

const entry = (path: string[], purpose: Purpose = 'investment', base = '10', subtitle = ''): WalletEntry => ({
  purpose,
  base,
  path,
  row: {
    id: path.join('/'),
    title: path.at(-1) ?? '',
    detail: '',
    fullName: path.join(' · '),
    subtitle,
    balance: base,
    icon: {},
    color: undefined,
    haystack: path.join(' ').toLowerCase(),
  } as WalletRow,
})

describe('walletTreeGroups', () => {
  it('puts a sub-account under its parent with only its own name', () => {
    const [group] = walletTreeGroups([entry(['Bybit']), entry(['Bybit', 'Futures'])])
    expect(group.items.map((item) => [item.name, item.depth])).toEqual([
      ['Bybit', 0],
      ['Futures', 1],
    ])
    expect(group.items[0].childKeys).toEqual([group.items[1].key])
  })

  it('adds a parent that is not on offer as a heading that cannot be picked', () => {
    const [group] = walletTreeGroups([entry(['Bybit', 'Futures']), entry(['Bybit', 'Spot'])])
    expect(group.items.map((item) => item.name)).toEqual(['Bybit', 'Futures', 'Spot'])
    expect(group.items[0].row).toBeNull()
  })

  it('without purposes shows a parent once with every sub-account, whatever their purposes', () => {
    const groups = walletTreeGroups(
      [
        entry(['Bank'], 'everyday'),
        entry(['Bank', 'Card'], 'everyday'),
        entry(['Cash'], 'everyday'),
        entry(['Bank', 'Pillow'], 'savings'),
      ],
      false,
    )
    expect(groups).toHaveLength(1)
    expect(groups[0].purpose).toBeNull()
    expect(groups[0].items.map((item) => [item.name, item.depth])).toEqual([
      ['Bank', 0],
      ['Card', 1],
      ['Pillow', 1],
      ['Cash', 0],
    ])
    expect(groups[0].items.filter((item) => item.name === 'Bank')).toHaveLength(1)
  })

  it('groups by purpose in the fixed order and sums each group', () => {
    const groups = walletTreeGroups([
      entry(['Bybit'], 'investment', '5'),
      entry(['Cash'], 'everyday', '2'),
      entry(['Card'], 'everyday', '3'),
    ])
    expect(groups.map((group) => [group.purpose, group.total])).toEqual([
      ['everyday', '5'],
      ['investment', '5'],
    ])
  })
})

describe('visibleItems', () => {
  const [group] = walletTreeGroups([
    entry(['Bybit']),
    entry(['Bybit', 'Futures']),
    entry(['Bybit', 'Spot']),
    entry(['Okx']),
  ])

  it('hides the children of a collapsed parent', () => {
    const collapsed = new Set([group.items[0].key])
    expect(visibleItems(group.items, collapsed, '').map((item) => item.name)).toEqual(['Bybit', 'Okx'])
  })

  it('keeps the parent of a match and drops what does not match', () => {
    const collapsed = new Set([group.items[0].key])
    expect(visibleItems(group.items, collapsed, 'fut').map((item) => item.name)).toEqual(['Bybit', 'Futures'])
  })

  it('does not match a child by its parent name', () => {
    expect(visibleItems(group.items, new Set(), 'bybit').map((item) => item.name)).toEqual(['Bybit'])
  })
})

describe('highlightParts', () => {
  it('flags every match, any case', () => {
    expect(highlightParts('Spot spot', 'SPOT')).toEqual([
      { text: 'Spot', hit: true },
      { text: ' ', hit: false },
      { text: 'spot', hit: true },
    ])
  })

  it('returns the whole text without a search', () => {
    expect(highlightParts('Bybit', ' ')).toEqual([{ text: 'Bybit', hit: false }])
  })
})

describe('one tree without sections (owner, 30.11)', () => {
  it('shows a parent once and puts everyday money first, keeping the order inside a subtree', () => {
    const [group, ...rest] = walletTreeGroups(
      [
        entry(['Bybit', 'Futures'], 'investment'),
        entry(['Т-Банк', 'Подушка'], 'savings'),
        entry(['Т-Банк', 'Карта RUB'], 'everyday'),
        entry(['Cash'], 'everyday'),
      ],
      false,
    )
    expect(rest).toEqual([])
    expect(group.purpose).toBeNull()
    expect(group.items.map((item) => item.name)).toEqual(['Т-Банк', 'Подушка', 'Карта RUB', 'Cash', 'Bybit', 'Futures'])
  })
})
