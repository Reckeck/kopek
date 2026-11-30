import { describe, expect, it } from 'vitest'

import { balanceSteps, expectedLine, itemsAround } from './expected-line'

const t = (key: string, params?: Record<string, unknown>) => `${key}${params ? JSON.stringify(params) : ''}`
const day = (iso: string) => iso.slice(5)

function view(patch: Partial<ExpectedView> = {}): ExpectedView {
  return {
    id: 'one',
    kind: 'deposit_close',
    from: { store: 'deposit' },
    to_store_id: 'card',
    asset: { symbol: 'RUB', name: 'Russian Ruble', kind: 'fiat' } as unknown as AssetRef,
    amount: '250000',
    earliest: '2026-12-02',
    latest: '2027-01-21',
    state: 'in_transit',
    reserve: false,
    note: '',
    created_at: '2026-11-22T00:00:00Z',
    overdue: false,
    own_money: true,
    ...patch,
  }
}

const names = new Map([
  ['deposit', 'Вклад Сбер'],
  ['card', 'Сбер · Карта'],
  ['pillow', 'Подушка'],
])

describe('expected line', () => {
  it('reads an in-transit item from the target as money coming, from the source as money leaving', () => {
    const coming = expectedLine(view(), 'in', names, t, day)
    expect(coming).toMatchObject({ amount: 250000, mark: 'transit', caption: 'expected.row.expected' })
    expect(coming.title).toBe('expected.row.from{"name":"Вклад Сбер"}')
    expect(coming.subtitle).toBe('expected.row.transit{"date":"01-21"}')
    const leaving = expectedLine(
      view({ state: 'planned', reserve: true, earliest: '2026-12-01', latest: '2026-12-01' }),
      'out',
      names,
      t,
      day,
    )
    expect(leaving).toMatchObject({ amount: -250000, mark: 'planned', caption: 'expected.row.reserved' })
    expect(leaving.subtitle).toBe('expected.row.planned{"date":"12-01"}')
  })

  it('names outside money by its note, else its kind; an overdue one says so', () => {
    const refund = view({ kind: 'refund', from: null, own_money: false, note: 'Возврат за наушники', overdue: true })
    expect(expectedLine(refund, 'in', names, t, day)).toMatchObject({ title: 'Возврат за наушники', mark: 'refund' })
    expect(expectedLine({ ...refund, note: '' }, 'in', names, t, day).title).toBe('expected.kind.refund')
    expect(expectedLine(refund, 'in', names, t, day).subtitle).toBe('expected.row.overdue{"date":"01-21"}')
  })

  it('keeps the open items around the accounts and steps the balance by their latest dates', () => {
    const items = [
      view(),
      view({
        id: 'two',
        from: { store: 'card' },
        to_store_id: 'pillow',
        amount: '50000',
        state: 'planned',
        latest: '2026-12-01',
      }),
      view({ id: 'done', state: 'arrived' }),
      view({ id: 'inside', from: { store: 'card' }, to_store_id: 'card' }),
    ]
    const around = itemsAround(items, new Set(['card']))
    expect(around.map((entry) => [entry.view.id, entry.side])).toEqual([
      ['one', 'in'],
      ['two', 'out'],
    ])
    expect(balanceSteps(64000, around).map((step) => step.balance)).toEqual([14000, 264000])
  })
})
