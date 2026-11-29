import { txLegs } from '@/shared/lib/transactions'

/**
 * «Проверка за 90 дней» (boards 484850, 1031530): each run as a row — where the money goes, the day, the sum — and
 * how often the rule fires and how much it moves in all.
 */
export interface SimulationRow {
  key: string
  run: SimulatedRun
  failed: boolean
  /** The wallet the money leaves or comes to; empty without an operation. */
  from: string
  /** The receiving wallet of a transfer. */
  to: string
  amount: string | null
  currency: string | null
}

export function simulationRows(runs: readonly SimulatedRun[]): SimulationRow[] {
  return runs.map((run) => {
    const failed = typeof run.outcome === 'object' && 'rejected' in run.outcome
    const leg = failed || run.outcome === 'skipped' || !run.transaction ? null : (txLegs(run.transaction)[0] ?? null)
    return {
      key: `${run.automation_id}:${run.planned_at}`,
      run,
      failed,
      from: leg?.store_id ?? '',
      to: leg?.to_store_id ?? '',
      amount: leg ? leg.amount.replace(/^-/, '') : null,
      currency: leg?.asset.symbol ?? null,
    }
  })
}

/** How many runs make an operation and the sum they move, in the first run's currency (others are left out). */
export function simulationTotal(rows: readonly SimulationRow[]): {
  count: number
  amount: number
  currency: string | null
} {
  const made = rows.filter((row) => row.amount !== null)
  const currency = made[0]?.currency ?? null
  const amount = made.filter((row) => row.currency === currency).reduce((sum, row) => sum + Number(row.amount), 0)
  return { count: made.length, amount, currency }
}
