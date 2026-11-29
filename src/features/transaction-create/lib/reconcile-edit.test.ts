import { describe, expect, it } from 'vitest'

import { adjustmentAfter, reconcileEditPlan } from './reconcile-edit'

const asset = (symbol: string) =>
  ({ symbol, name: symbol, coingecko_id: null, chain: null, contract: null }) as AssetRef
const adjustment = (lines: Array<[string, string, string]>) =>
  ({
    adjustment: {
      meta: {
        id: 'adj1',
        timestamp: '2026-11-10T08:00:00Z',
        comment: 'note',
        flow_id: null,
        contact_id: null,
        origin: 'user',
      },
      store_id: 'acc',
      fee: null,
      lines: lines.map(([symbol, before, after]) => ({ asset: asset(symbol), before, after, price: null })),
    },
  }) as unknown as Transaction
const line = (symbol: string, before: string) => ({ asset: asset(symbol), before })

describe('reconcileEditPlan', () => {
  it('a new amount replaces the correction and keeps its date', () => {
    const plan = reconcileEditPlan(adjustment([['RUB', '1000', '900']]), line('RUB', '1000'), '950')
    expect(plan).toMatchObject({ action: 'update', id: 'adj1' })
    expect(plan.action === 'update' && plan.input).toMatchObject({
      type: 'adjustment',
      store_id: 'acc',
      common: { timestamp: '2026-11-10T08:00:00Z', comment: 'note' },
      lines: [{ asset: { symbol: 'RUB' }, actual: '950' }],
    })
    expect(plan.restore).toMatchObject({ lines: [{ actual: '900' }] })
  })

  it('no difference deletes the correction', () => {
    expect(reconcileEditPlan(adjustment([['RUB', '1000', '900']]), line('RUB', '1000'), '1000')).toMatchObject({
      action: 'delete',
      id: 'adj1',
    })
  })

  it('no difference on one asset keeps the other assets of the correction', () => {
    const plan = reconcileEditPlan(
      adjustment([
        ['RUB', '1000', '900'],
        ['USD', '5', '7'],
      ]),
      line('RUB', '1000'),
      '1000',
    )
    expect(plan.action === 'update' && plan.input).toMatchObject({ lines: [{ asset: { symbol: 'USD' }, actual: '7' }] })
  })

  it('opens with the balance the correction set', () => {
    expect(adjustmentAfter(adjustment([['RUB', '1000', '900']]), 'rub')).toBe('900')
  })
})
