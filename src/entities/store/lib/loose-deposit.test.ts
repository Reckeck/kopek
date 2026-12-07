import { describe, expect, it } from 'vitest'

import { depositBanks, isLooseDeposit, looseDeposits } from './loose-deposit'

const node = (name: string, extra: Partial<Store> = {}, children: StoreTreeNode[] = []) =>
  ({
    store: {
      id: name,
      name,
      kind: 'bank',
      purpose: 'savings',
      parent_id: null,
      sub_type: null,
      archived: false,
      ...extra,
    },
    children,
  }) as unknown as StoreTreeNode

describe('isLooseDeposit', () => {
  it('is a live top-level savings bank account without a type and without sub-accounts', () => {
    expect(isLooseDeposit(node('Old deposit'))).toBe(true)
  })

  it('is not an everyday account, a typed one, a sub-account, an archived one or a bank with sub-accounts', () => {
    expect(isLooseDeposit(node('Card', { purpose: 'everyday' }))).toBe(false)
    expect(isLooseDeposit(node('Typed', { sub_type: 'savings' }))).toBe(false)
    expect(isLooseDeposit(node('Sub', { parent_id: 'bank' }))).toBe(false)
    expect(isLooseDeposit(node('Gone', { archived: true }))).toBe(false)
    expect(isLooseDeposit(node('Bank', {}, [node('Sub', { parent_id: 'Bank' })]))).toBe(false)
    expect(isLooseDeposit(node('Exchange', { kind: 'exchange' }))).toBe(false)
  })
})

describe('looseDeposits and depositBanks', () => {
  const roots = [
    node('Card', { purpose: 'everyday' }),
    node('Old deposit'),
    node('Bank', {}, [node('Sub', { parent_id: 'Bank', sub_type: 'savings' })]),
    node('Exchange', { kind: 'exchange', purpose: 'investment' }),
    node('Gone', { purpose: 'everyday', archived: true }),
  ]

  it('lists the loose deposits of the vault', () => {
    expect(looseDeposits(roots).map((item) => item.store.name)).toEqual(['Old deposit'])
  })

  it('offers the live top-level banks that are not loose deposits, without their sub-accounts', () => {
    const banks = depositBanks(roots)
    expect(banks.map((item) => item.store.name)).toEqual(['Card', 'Bank'])
    expect(banks.every((item) => item.children.length === 0)).toBe(true)
  })

  it('never offers the account being moved', () => {
    expect(depositBanks(roots, 'Card').map((item) => item.store.name)).toEqual(['Bank'])
  })
})
