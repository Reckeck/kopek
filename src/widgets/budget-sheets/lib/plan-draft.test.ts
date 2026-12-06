import { describe, expect, it } from 'vitest'

import {
  afterRows,
  fieldsValid,
  lowView,
  manualError,
  percentError,
  planFields,
  sameFields,
  toPlanDraft,
} from './plan-draft'

const stored = {
  savings_rate: '0.15',
  daily_budget_mode: 'month',
  manual_income: null,
  manual_expenses: '900',
  carry_since: null,
} as const

describe('plan draft', () => {
  it('starts from the stored plan', () => {
    expect(planFields(stored, '')).toEqual({
      percent: '15',
      mode: 'month',
      manualIncome: '',
      manualExpenses: '900',
      carry: false,
      timezone: '',
      rule: [],
    })
  })

  it('carries the put-aside rule: the stored one as lines, an edited one into the draft, a wrong one refused', () => {
    const fields = planFields({ ...stored, put_aside: { pots: [{ pot: 'fund', share: '40', fixed: null }] } }, '')
    expect(fields.rule).toEqual([{ pot: 'fund', mode: 'share', value: '40' }])
    const edited = { ...fields, rule: [...fields.rule, { pot: 'goal:trip', mode: 'fixed' as const, value: '3000' }] }
    expect(toPlanDraft(edited, null, '2026-01')?.put_aside).toEqual({
      pots: [
        { pot: 'fund', share: '40', fixed: null },
        { pot: 'goal:trip', share: null, fixed: '3000' },
      ],
    })
    expect(sameFields(fields, edited)).toBe(false)
    expect(
      sameFields(fields, { ...fields, rule: [...fields.rule, { pot: 'goal:trip', mode: 'share', value: '' }] }),
    ).toBe(true)
    expect(fieldsValid({ ...fields, rule: [{ pot: 'fund', mode: 'share', value: '140' }] })).toBe(false)
  })

  it('turns valid fields into the draft the core takes', () => {
    const fields = { ...planFields(stored, ''), percent: '12,5', carry: true, manualIncome: '0' }
    expect(toPlanDraft(fields, null, '2026-01')).toEqual({
      savings_rate: '0.125',
      daily_budget_mode: 'month',
      manual_income: null,
      manual_expenses: '900',
      carry_since: '2026-01',
      put_aside: { pots: [] },
    })
    expect(toPlanDraft(fields, '2025-07', '2026-01')?.carry_since).toBe('2025-07')
  })

  it('refuses a share outside 0…100 and a negative usual month', () => {
    expect(percentError('')).toBe('percent')
    expect(percentError('101')).toBe('percent')
    expect(percentError('abc')).toBe('percent')
    expect(percentError('0')).toBeNull()
    expect(manualError('')).toBeNull()
    expect(manualError('-5')).toBe('amount')
    const fields = { ...planFields(stored, ''), percent: '140' }
    expect(fieldsValid(fields)).toBe(false)
    expect(toPlanDraft(fields, null, '2026-01')).toBeNull()
  })

  it('knows a touched draft from an untouched one', () => {
    const fields = planFields(stored, '')
    expect(sameFields(fields, { ...fields, percent: ' 15 ' })).toBe(true)
    expect(sameFields(fields, { ...fields, carry: true })).toBe(false)
  })

  it('lists was → will be with the difference', () => {
    const parts = { income: '5000', fixed: '600', put_aside: '500', flexible: '3900', per_day: '125.81' }
    const rows = afterRows({
      before: parts,
      after: { ...parts, put_aside: '1250', flexible: '3150', per_day: '101.61' },
    })
    expect(rows.map((row) => [row.key, row.delta])).toEqual([
      ['fixed', 0],
      ['put_aside', 750],
      ['flexible', -750],
      ['per_day', -24.2],
    ])
  })

  it('names the lowest point: the eve of an income, a shortage', () => {
    expect(
      lowView({ date: '2026-12-17', balance: '14200', next_income: '2026-12-18', next_income_name: 'Аванс' }),
    ).toMatchObject({
      day: 17,
      eve: true,
      short: false,
      incomeName: 'Аванс',
    })
    expect(lowView({ date: '2026-12-31', balance: '-300', next_income: null, next_income_name: null })).toMatchObject({
      eve: false,
      short: true,
      incomeDay: null,
    })
  })
})
