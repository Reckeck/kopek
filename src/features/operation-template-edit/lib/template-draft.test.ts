import { describe, expect, it } from 'vitest'

import { draftErrors, draftInput, draftOf } from './template-draft'

const rub: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const stored: OperationTemplate = {
  id: 't1',
  name: 'Аванс',
  archived: false,
  created_at: '2026-11-01T00:00:00Z',
  kind: 'income',
  store_id: 'card',
  asset: rub,
  categories: ['salary'],
  comment: '',
  period_rule: { custom: { kind: 'half', offset: -1, half: 'first' } },
}

describe('the template editor (B13)', () => {
  it('opens a stored template with its «свой» rule and gives it back as input', () => {
    const draft = draftOf(stored)
    expect(draft.choice).toBe('custom')
    expect(draft.custom).toEqual({ kind: 'half', offset: -1, half: 'first' })
    expect(draftInput(draft, rub, stored)).toEqual({
      name: 'Аванс',
      kind: 'income',
      categories: ['salary'],
      comment: '',
      store_id: 'card',
      asset: rub,
      period_rule: { custom: { kind: 'half', offset: -1, half: 'first' } },
    })
  })

  it('wants a name, a category and an account; an amount is optional but positive', () => {
    const errors = draftErrors(draftOf(null, 'expense'), [], null)
    expect(errors.name).toBeTruthy()
    expect(errors.category).toBeTruthy()
    expect(errors.storeId).toBeTruthy()
    expect(errors.amount).toBeNull()
    expect(draftErrors({ ...draftOf(stored), amount: '-5' }, [], 't1').amount).toBeTruthy()
  })

  it('a name taken by another live template is refused, its own and an archived one are not', () => {
    const draft = { ...draftOf(stored), name: ' аванс ' }
    expect(draftErrors(draft, [stored], 't1').name).toBeNull()
    expect(draftErrors(draft, [stored], null).name).toBe('Шаблон с таким названием уже есть')
    expect(draftErrors(draft, [{ ...stored, archived: true }], null).name).toBeNull()
  })
})
