import { describe, expect, it } from 'vitest'

import { emptyQuickForm, quickFormToInput, type QuickFormState } from './quick-form'
import { followTemplatePeriod, templateSaveOf } from './quick-template'

const rub: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const october1: OpPeriod = { kind: 'half', start: '2026-10-01', end: '2026-10-15' }
const advance = (extra: Partial<QuickFormState> = {}): QuickFormState => ({
  ...emptyQuickForm('topup', 'card'),
  amount: '40000',
  categories: ['salary'],
  timestamp: '2026-11-05T10:00',
  period: october1,
  periodOwn: true,
  template: { id: 't1', categories: ['salary'], period: october1, contactId: '' },
  ...extra,
})
const saveOf = (form: QuickFormState) => templateSaveOf(form, quickFormToInput(form, rub))

describe('a quick operation made from a template (B14)', () => {
  it('goes through the template with the moment, amount, account and note of the form', () => {
    const save = saveOf(advance({ note: 'ноябрь' }))
    expect(save?.template).toMatchObject({ template_id: 't1', amount: '40000', store_id: 'card', comment: 'ноябрь' })
    expect(save?.template.no_period_rule).toBeUndefined()
  })

  it('a removed period goes as «really none»', () => {
    expect(saveOf(advance({ period: null }))?.template.no_period_rule).toBe(true)
  })

  it('what the template cannot carry falls back to the plain write', () => {
    expect(saveOf(advance({ categories: ['bonus'] }))).toBeNull()
    expect(saveOf(advance({ period: { kind: 'month', start: '2026-10-01', end: '2026-10-31' } }))).toBeNull()
    expect(saveOf(advance({ assetCode: 'USD' }))).toBeNull()
    expect(saveOf(advance({ template: null }))).toBeNull()
  })

  it('a template stores no price tags: an expense with them is written plainly (purchase-items)', () => {
    const expense = advance({ kind: 'payment', categories: ['salary'], items: [{ title: '', price: '100' }] })
    expect(saveOf(expense)).toBeNull()
  })
})

describe('the money date moves under a picked template', () => {
  const november1: OpPeriod = { kind: 'half', start: '2026-11-01', end: '2026-11-15' }

  it('the rule’s new period replaces the old one and the save stays the template’s', () => {
    const moved = followTemplatePeriod(advance({ timestamp: '2026-12-03T10:00' }), november1)
    expect(moved?.period).toEqual(november1)
    expect(moved?.template?.period).toEqual(november1)
    expect(moved && saveOf(moved)?.template.template_id).toBe('t1')
  })

  it('a period the user chose, the same period or no rule leave the form alone', () => {
    const own: OpPeriod = { kind: 'month', start: '2026-10-01', end: '2026-10-31' }
    expect(followTemplatePeriod(advance({ period: own }), november1)).toBeNull()
    expect(followTemplatePeriod(advance(), october1)).toBeNull()
    expect(
      followTemplatePeriod(
        advance({ template: { id: 't1', categories: ['salary'], period: null, contactId: '' } }),
        november1,
      ),
    ).toBeNull()
  })
})
