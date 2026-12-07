import { describe, expect, it } from 'vitest'

import {
  archivedRoots,
  capitalClassOf,
  capitalClasses,
  changeOver,
  changeSince,
  classLines,
  splitRented,
  withTransit,
} from './capital-classes'

const node = (
  name: string,
  kind: StoreKind,
  purpose: Purpose,
  base: string,
  children: StoreTreeNode[] = [],
  archived = false,
) => ({ store: { id: name, name, kind, purpose, archived }, subtree_base: base, children }) as unknown as StoreTreeNode
const point = (month: string, net: number) => ({ month, net: String(net) }) as NetworthPoint

describe('capitalClassOf', () => {
  it('sorts crypto and property by kind, the rest by purpose', () => {
    expect(capitalClassOf({ kind: 'exchange', purpose: 'savings' })).toBe('crypto')
    expect(capitalClassOf({ kind: 'property', purpose: 'everyday' })).toBe('property')
    expect(capitalClassOf({ kind: 'bank', purpose: 'savings' })).toBe('invest')
    expect(capitalClassOf({ kind: 'bank', purpose: 'investment' })).toBe('invest')
    expect(capitalClassOf({ kind: 'cash', purpose: 'transit' })).toBe('everyday')
  })

  it('puts a loan in «Долги» whatever its group', () => {
    expect(capitalClassOf({ kind: 'liability', purpose: 'everyday' })).toBe('debts')
    expect(capitalClassOf({ kind: 'liability', purpose: 'savings' })).toBe('debts')
  })

  it('puts a business account in «Деловые» whatever its kind', () => {
    expect(capitalClassOf({ kind: 'bank', purpose: 'everyday', business: true })).toBe('business')
  })
})

describe('capitalClasses', () => {
  it('keeps the fixed order, drops empty classes and splits the shares of what is owned', () => {
    const classes = capitalClasses([
      node('Flat', 'property', 'everyday', '300'),
      node('Card', 'bank', 'everyday', '100'),
      node('Loan', 'liability', 'savings', '-50'),
      node('Old', 'bank', 'everyday', '999', [], true),
    ])
    expect(classes.map((entry) => [entry.key, entry.total, entry.pct])).toEqual([
      ['everyday', 100, 25],
      ['property', 300, 75],
      ['debts', -50, 0],
    ])
  })
})

describe('splitRented', () => {
  it('lists owned property apart from rented homes', () => {
    const rented = { ...node('Condo', 'property', 'everyday', '0') }
    rented.store = { ...rented.store, property: { category: 'flat', rented: true } } as Store
    const owned = node('Flat', 'property', 'everyday', '300')
    const split = splitRented([rented, owned])
    expect(split.owned.map((entry) => entry.store.name)).toEqual(['Flat'])
    expect(split.rented.map((entry) => entry.store.name)).toEqual(['Condo'])
  })
})

describe('archivedRoots', () => {
  it('keeps only archived top-level accounts, property apart, by name', () => {
    const split = archivedRoots([
      node('Card', 'bank', 'everyday', '100', [node('Old pocket', 'bank', 'everyday', '0', [], true)]),
      node('Wise', 'bank', 'savings', '0', [], true),
      node('Bike', 'property', 'everyday', '0', [], true),
      node('Alfa', 'bank', 'everyday', '0', [], true),
      node('Miles', 'loyalty', 'everyday', '0', [], true),
    ])
    expect(split.accounts.map((entry) => entry.store.name)).toEqual(['Alfa', 'Miles', 'Wise'])
    expect(split.property.map((entry) => entry.store.name)).toEqual(['Bike'])
  })

  it('is empty without archived accounts', () => {
    expect(archivedRoots([node('Card', 'bank', 'everyday', '100')])).toEqual({ accounts: [], property: [] })
  })
})

describe('classLines', () => {
  it('puts sub-accounts under their parent one step in, archived ones left out', () => {
    const tree = [
      node('Bybit', 'exchange', 'everyday', '5', [
        node('Spot', 'exchange', 'everyday', '3'),
        node('Gone', 'exchange', 'everyday', '0', [], true),
      ]),
    ]
    expect(classLines(tree).map((line) => [line.node.store.name, line.depth])).toEqual([
      ['Bybit', 0],
      ['Spot', 1],
    ])
  })
})

describe('changeSince / changeOver', () => {
  it('reads the change from the window start to the last point', () => {
    expect(changeSince([point('2026-09', 100), point('2026-10', 120), point('2026-11', 150)], '2026-10')).toEqual({
      amount: 30,
      pct: 25,
    })
  })

  it('counts a class that did not exist at the start from zero', () => {
    expect(changeSince([point('2026-11', 40)], '2026-09')).toEqual({ amount: 40, pct: null })
    expect(changeSince([], '2026-09')).toBeNull()
  })

  it('drops a percentage from a tiny start', () => {
    expect(changeOver([{ value: 27 }, { value: 1560 }])).toEqual({ amount: 1533, pct: null })
  })

  it('needs two months for the hero change', () => {
    expect(changeOver([{ value: 200 }, { value: 150 }])).toEqual({ amount: -50, pct: -25 })
    expect(changeOver([{ value: 200 }])).toBeNull()
  })
})

describe('withTransit', () => {
  it('moves own money on the way out of its source class into «В пути», the capital unchanged', () => {
    const deposit = node('Deposit', 'bank', 'savings', '0')
    const roots = [node('Card', 'bank', 'everyday', '64000'), node('Pillow', 'bank', 'savings', '560000', [deposit])]
    const split = withTransit(capitalClasses(roots), roots, [{ store_id: 'Deposit', outgoing_base: '250000' }])
    expect(split.transit).toBe(250000)
    expect(split.classes.find((entry) => entry.key === 'invest')?.total).toBe(310000)
    expect(split.classes.reduce((sum, entry) => sum + entry.total, 0) + split.transit).toBe(624000)
    expect(split.transitPct + split.classes.reduce((sum, entry) => sum + entry.pct, 0)).toBeCloseTo(100)
  })
})
