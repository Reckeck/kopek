import { describe, expect, it } from 'vitest'

import { draftError, emptyLine, inputOf } from './draft-input'

const draft = () => ({
  kind: 'invoice' as DocumentKind,
  contactId: 'c',
  date: '2026-11-27',
  dueAt: '',
  currency: 'EUR',
  lines: [{ title: 'Design', quantity: '1', price: '900' }, emptyLine()],
})

describe('draft-input', () => {
  it('leaves blank lines and an empty term out, lower-cases the currency', () => {
    const input = inputOf(draft())
    expect(input.lines).toHaveLength(1)
    expect(input.due_at).toBeUndefined()
    expect(input.currency).toBe('eur')
  })

  it('asks for a line, its title and a sane sum', () => {
    expect(draftError(draft())).toBeNull()
    expect(draftError({ ...draft(), lines: [emptyLine()] })).toBe('documents.needLine')
    expect(draftError({ ...draft(), lines: [{ title: '', quantity: '1', price: '5' }] })).toBe('documents.lineTitle')
    expect(draftError({ ...draft(), lines: [{ title: 'X', quantity: '0', price: '5' }] })).toBe('documents.lineSum')
  })
})
