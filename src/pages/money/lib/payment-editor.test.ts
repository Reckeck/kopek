import { describe, expect, it } from 'vitest'

import { editPaymentQuery, newPaymentQuery, withoutPaymentEditor } from './payment-editor'

describe('payment editor address on «Месяц»', () => {
  it('edits a payment by its id, the shown month kept', () => {
    expect(editPaymentQuery({ month: '2026-11' }, 'rent-1')).toEqual({
      month: '2026-11',
      new: undefined,
      edit: 'rent-1',
      kind: 'repeat',
    })
  })

  it('opens a new regular payment, with a preset when given', () => {
    expect(newPaymentQuery({}, null)).toEqual({ edit: undefined, kind: undefined, new: 'regular' })
    expect(newPaymentQuery({ month: '2026-11' }, { amount: '500' })).toEqual({
      month: '2026-11',
      edit: undefined,
      kind: undefined,
      new: 'regular',
      preset: '{"amount":"500"}',
    })
  })

  it('drops the editor keys and nothing else', () => {
    expect(
      withoutPaymentEditor({ month: '2026-11', edit: 'rent-1', kind: 'repeat', new: 'regular', preset: '{}' }),
    ).toEqual({ month: '2026-11' })
  })

  it('leaves an address without an editor as it is', () => {
    const query = { month: '2026-11' }
    expect(withoutPaymentEditor(query)).toBe(query)
  })
})
