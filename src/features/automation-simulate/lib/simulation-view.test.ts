import { describe, expect, it } from 'vitest'

import { simulationRows, simulationTotal } from './simulation-view'

const rub = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null } as AssetRef
const price = {
  price_usd: null,
  price_base: null,
  price_base_currency: null,
  fx_override: null,
} as unknown as PriceStamp
const meta = { categories: [], comment: '' } as unknown as TxMeta
const transfer = (amount: string): Transaction =>
  ({
    transfer: {
      meta,
      from: { store: 's1' },
      to: { store: 's2' },
      asset: rub,
      amount,
      fee: null,
      price,
      network: null,
      tx_hash: null,
      debt: null,
    },
  }) as unknown as Transaction
const run = (at: string, outcome: AutomationOutcome, transaction: Transaction | null): SimulatedRun => ({
  automation_id: 'a1',
  automation_name: 'Зарплата → вклад',
  planned_at: at,
  outcome,
  transaction,
})

describe('simulation view', () => {
  const rows = simulationRows([
    run('2026-12-05T09:00:00Z', { created: { tx_id: 't1' } }, transfer('20000')),
    run('2027-01-05T09:00:00Z', { created: { tx_id: 't2' } }, transfer('20000')),
    run('2027-02-05T09:00:00Z', 'skipped', null),
  ])

  it('reads where the money goes and how much', () => {
    expect(rows[0]).toMatchObject({ from: 's1', to: 's2', amount: '20000', currency: 'RUB', failed: false })
    expect(rows[2]).toMatchObject({ amount: null, from: '' })
  })

  it('counts the runs that make an operation and adds up their sums', () => {
    expect(simulationTotal(rows)).toEqual({ count: 2, amount: 40000, currency: 'RUB' })
  })
})
