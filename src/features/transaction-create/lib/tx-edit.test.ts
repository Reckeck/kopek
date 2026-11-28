import { describe, expect, it } from 'vitest'

import { txEditPlan } from './tx-edit'

const meta = (origin: unknown = 'user') => ({
  id: 't1',
  timestamp: '2026-11-10T08:00:00Z',
  comment: '',
  categories: [],
  origin,
})
const tx = (kind: string, extra: object = {}, origin?: unknown) =>
  ({ [kind]: { meta: meta(origin), ...extra } }) as unknown as Transaction

describe('txEditPlan', () => {
  it('a correction is edited as a reconcile', () => {
    expect(txEditPlan(tx('adjustment', { store_id: 'a', lines: [] }))).toMatchObject({ type: 'reconcile' })
  })

  it('names the reason per kind', () => {
    expect(txEditPlan(tx('trade_spot'))).toEqual({ type: 'blocked', reason: 'opCard.cannotEdit.trade' })
    expect(txEditPlan(tx('trade_futures'))).toEqual({ type: 'blocked', reason: 'opCard.cannotEdit.trade' })
    expect(txEditPlan(tx('defi'))).toEqual({ type: 'blocked', reason: 'opCard.cannotEdit.defi' })
    expect(txEditPlan(tx('payment', {}, { import: { exec_id: 'e' } }))).toEqual({
      type: 'blocked',
      reason: 'opCard.cannotEdit.import',
    })
    expect(
      txEditPlan(
        tx('topup', {
          parts: [{}],
          asset: { symbol: 'RUB' },
          fee: null,
          from: null,
          store_id: 'a',
          amount: '1',
          details: {},
        }),
      ),
    ).toEqual({ type: 'blocked', reason: 'opCard.cannotEdit.parts' })
  })
})
