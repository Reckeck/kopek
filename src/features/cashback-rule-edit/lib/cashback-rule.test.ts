import { describe, expect, it } from 'vitest'

import { emptyRuleForm, ruleErrors, ruleFormOf, ruleOf } from './cashback-rule'

describe('the cashback rule form', () => {
  it('reads a stored rule and writes it back unchanged', () => {
    const rule: CashbackRule = {
      percent: '3',
      per_operation_cap: '50',
      excluded_categories: ['fuel'],
      pay_store_id: 'bonus',
      delay_days: 30,
    }
    expect(ruleOf(ruleFormOf(rule))).toEqual(rule)
  })

  it('writes nothing for a blank cap and 0 days for a blank delay', () => {
    const rule = ruleOf({ ...emptyRuleForm(), percent: ' 5 ' })
    expect(rule).toEqual({ percent: '5', excluded_categories: [], delay_days: 0 })
  })

  it('wants a percent between 0 and 100 and caps that are not negative', () => {
    expect(ruleErrors({ ...emptyRuleForm(), percent: '' }).percent).toBeTruthy()
    expect(ruleErrors({ ...emptyRuleForm(), percent: '101' }).percent).toBeTruthy()
    expect(ruleErrors({ ...emptyRuleForm(), percent: '100' }).percent).toBeNull()
    expect(ruleErrors({ ...emptyRuleForm(), percent: '3', perMonthCap: '-1' }).perMonthCap).toBeTruthy()
    expect(ruleErrors({ ...emptyRuleForm(), percent: '3', delayDays: '1.5' }).delayDays).toBeTruthy()
    expect(ruleErrors({ ...emptyRuleForm(), percent: '3' })).toEqual({
      percent: null,
      perOperationCap: null,
      perMonthCap: null,
      minPurchase: null,
      delayDays: null,
    })
  })
})
