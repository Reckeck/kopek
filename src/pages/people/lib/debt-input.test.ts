import { describe, expect, it } from 'vitest'

import { fiatRef } from '@/shared/lib/asset-ref'

import { debtMoment, debtTransferInput, returnEffect, walletFor } from './debt-input'

const draft = { storeId: 's1', contactId: 'c1', asset: fiatRef('USD'), amount: ' 100 ', day: '' }
type Transfer = Extract<TransactionInput, { type: 'transfer' }>

describe('debtTransferInput', () => {
  it('lends from the wallet to the person', () => {
    const input = debtTransferInput({ ...draft, effect: 'lend' }) as Transfer
    expect(input.from).toEqual({ store: 's1' })
    expect(input.to).toEqual({ contact: { contact_id: 'c1', account_id: null } })
    expect(input.debt).toBe('lend')
    expect(input.amount).toBe('100')
  })

  it('collects from the person into the wallet', () => {
    const input = debtTransferInput({ ...draft, effect: 'collect' }) as Transfer
    expect(input.from).toEqual({ contact: { contact_id: 'c1', account_id: null } })
    expect(input.to).toEqual({ store: 's1' })
  })

  it('borrows in and repays out', () => {
    expect((debtTransferInput({ ...draft, effect: 'borrow' }) as Transfer).to).toEqual({ store: 's1' })
    expect((debtTransferInput({ ...draft, effect: 'repay' }) as Transfer).from).toEqual({ store: 's1' })
  })
})

describe('returnEffect', () => {
  it('collects what they owe and repays what I owe', () => {
    expect(returnEffect(50)).toBe('collect')
    expect(returnEffect(-50)).toBe('repay')
  })
})

describe('debtMoment', () => {
  it('is now for today or a blank day', () => {
    expect(debtMoment('', '2026-11-27')).toBeNull()
    expect(debtMoment('2026-11-27', '2026-11-27')).toBeNull()
  })

  it('is the noon of another day', () => {
    expect(debtMoment('2026-11-20', '2026-11-27')).toBe(new Date('2026-11-20T12:00').toISOString())
  })
})

describe('walletFor', () => {
  const node = (id: string, binding: Binding) => ({ store: { id, binding } }) as unknown as StoreTreeNode
  it('picks the first wallet bound to the currency', () => {
    expect(
      walletFor([node('a', 'any'), node('b', { asset: fiatRef('usd') }), node('c', { asset: fiatRef('USD') })], 'USD'),
    ).toBe('b')
  })

  it('leaves the pick empty without one', () => {
    expect(walletFor([node('a', 'any')], 'USD')).toBe('')
  })
})
