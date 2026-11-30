import { describe, expect, it } from 'vitest'

import { emptyQuickForm, quickErrors, quickFormToInput, type QuickFormState } from './quick-form'
import { editedInput, txEditRequest, txRepeatRequest } from './quick-request'

const rub: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const october2: OpPeriod = { kind: 'half', start: '2026-10-16', end: '2026-10-31' }
const salary = (extra: Partial<QuickFormState> = {}): QuickFormState => ({
  ...emptyQuickForm('topup', 'card'),
  amount: '120000',
  categories: ['salary'],
  timestamp: '2026-11-05T10:00',
  ...extra,
})

describe('the period of a quick operation (spec redesign-b B3-B5)', () => {
  it('a salary of 5 Nov for 16-31 Oct carries the period, the date stays', () => {
    const input = quickFormToInput(salary({ period: october2 }), rub)
    expect(input.common.period).toEqual(october2)
    expect(input.common.no_period_rule).toBeUndefined()
    expect(input.common.timestamp?.slice(0, 10)).toBe(new Date('2026-11-05T10:00').toISOString().slice(0, 10))
  })

  it('«×» on a new operation sends «really none» and no period', () => {
    const input = quickFormToInput(salary({ period: null, periodOwn: true }), rub)
    expect(input.common.period).toBeUndefined()
    expect(input.common.no_period_rule).toBe(true)
  })

  it('an untouched operation leaves the period to the rule', () => {
    const input = quickFormToInput(salary(), rub)
    expect('period' in input.common).toBe(false)
    expect('no_period_rule' in input.common).toBe(false)
  })

  it('a transfer never carries a period (B4)', () => {
    const form = {
      ...emptyQuickForm('transfer', 'card'),
      toStoreId: 'cash',
      amount: '5',
      period: october2,
      periodOwn: true,
    }
    const input = quickFormToInput(form, rub)
    expect(input.common.period).toBeUndefined()
    expect(input.common.no_period_rule).toBeUndefined()
    expect(quickErrors(form).period).toBeNull()
  })

  it('a 366-day range saves, 367 days says so under the field', () => {
    expect(quickErrors(salary({ period: { kind: 'range', start: '2026-01-01', end: '2027-01-01' } })).period).toBeNull()
    expect(quickErrors(salary({ period: { kind: 'range', start: '2026-01-01', end: '2027-01-02' } })).period).toBe(
      'Период не длиннее 366 дней',
    )
  })
})

describe('«Изменить» and «Повторить» of an operation with a period', () => {
  const stored = (period?: OpPeriod, spread?: Spread) =>
    ({
      topup: {
        meta: {
          id: 'tx-1',
          timestamp: '2026-11-05T10:00:00Z',
          comment: '',
          categories: ['salary'],
          flow_id: null,
          contact_id: null,
          origin: 'manual',
          period,
          spread,
        },
        store_id: 'card',
        asset: rub,
        amount: '120000',
        fee: null,
        from: null,
        details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
        price: null,
      },
    }) as unknown as Transaction

  it('an edit starts on the stored period; a repeat leaves it to the rule', () => {
    expect(txEditRequest(stored(october2))?.period).toEqual(october2)
    expect(txRepeatRequest(stored(october2))).not.toHaveProperty('period')
  })

  it('the edit sends the form period and spread, drops «really none»; no stored spread comes back by itself', () => {
    const quarter: OpPeriod = { kind: 'quarter', start: '2026-10-01', end: '2026-12-31' }
    const spread: Spread = {
      mode: 'even',
      shares: [
        { month: '2026-10', amount: '40000' },
        { month: '2026-11', amount: '40000' },
        { month: '2026-12', amount: '40000' },
      ],
    }
    const base = stored(quarter, spread)
    expect(txEditRequest(base)?.spread).toEqual(spread)
    const kept = editedInput(quickFormToInput(salary({ period: quarter, periodOwn: true, spread }), rub), base)
    expect(kept.common.period).toEqual(quarter)
    expect(kept.common.spread).toEqual(spread)
    const moved = editedInput(quickFormToInput(salary({ period: october2, periodOwn: true }), rub), base)
    expect(moved.common.spread).toBeUndefined()
    const removed = editedInput(quickFormToInput(salary({ period: null, periodOwn: true }), rub), base)
    expect(removed.common.period).toBeUndefined()
    expect(removed.common.no_period_rule).toBeUndefined()
  })

  it('a one-month period never carries a spread; a manual spread that does not add up says so', () => {
    const spread: Spread = { mode: 'manual', shares: [{ month: '2026-10', amount: '1' }] }
    expect(quickFormToInput(salary({ period: october2, spread }), rub).common.spread).toBeUndefined()
    const quarter: OpPeriod = { kind: 'quarter', start: '2026-10-01', end: '2026-12-31' }
    const manual: Spread = {
      mode: 'manual',
      shares: [
        { month: '2026-10', amount: '10000' },
        { month: '2026-11', amount: '20000' },
        { month: '2026-12', amount: '60000' },
      ],
    }
    expect(quickErrors(salary({ period: quarter, spread: manual }), { asset: rub, toAsset: null }).spread).toMatch(
      /^Доли не складываются в сумму: осталось разнести 30[\s,\u00a0]000[.,]00\u00a0(RUB|₽)$/,
    )
  })
})
