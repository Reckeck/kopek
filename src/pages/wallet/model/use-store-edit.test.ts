import { describe, expect, it } from 'vitest'

import { storeUndoInput, storeUpdateInput } from './use-store-edit'

/** «Krugthai - Колин счёт»: a top-level bank in baht; the core keeps a binding on every wallet. */
const bank = {
  id: 'bank-1',
  name: 'Krugthai - Колин счёт',
  kind: 'bank',
  color: '',
  archived: false,
  note: '',
  parent_id: null,
  sub_type: null,
  binding: 'any',
  purpose: 'daily',
  contact_id: null,
  liability: null,
  custody: null,
  property: null,
  secured_by: null,
  exchange: null,
  currency: 'THB',
} as unknown as Store

describe('storeUpdateInput (Q101)', () => {
  it('sends a bank only its colour and note, no binding the core refuses on a top-level wallet', () => {
    const input = storeUpdateInput(bank, { color: 'swatch-green', note: 'Счёт Коли' })
    expect(input).toMatchObject({ id: 'bank-1', name: bank.name, color: 'swatch-green', note: 'Счёт Коли' })
    expect(input.binding).toBeNull()
    expect(input.custody).toBeNull()
    expect(input.property).toBeNull()
    expect(input.provider).toBeNull()
  })

  it('keeps the fields the core replaces on every update', () => {
    const loan = { ...bank, liability: { due_day: 5 }, contact_id: 'c1', secured_by: 'home' } as unknown as Store
    const input = storeUpdateInput(loan, { note: 'x' })
    expect(input.liability).toEqual({ due_day: 5 })
    expect(input.contact_id).toBe('c1')
    expect(input.secured_by).toBe('home')
  })

  it('undo puts the old colour back with the same fields', () => {
    const saved = { ...bank, color: 'swatch-green' }
    const input = storeUndoInput(saved, bank)
    expect(input.color).toBe('')
    expect(input.binding).toBeNull()
  })
})
