/** A row of «По счетам и валютам» (R7): the account, its spending in the report currency and, when it paid in another, the amounts as paid. */
export interface AccountRow {
  id: string
  name: string
  base: number
  native: { currency: string; amount: number }[]
}

/**
 * The accounts that paid something over the period, biggest first as the core sorts them; the original amounts only
 * when one of them is not in the report currency (a rouble card needs no second line).
 */
export function accountRows(report: SpendingByAccount): AccountRow[] {
  const base = report.currency.toUpperCase()
  return report.rows
    .filter((row) => Number(row.base) !== 0)
    .map((row) => {
      const native = row.native.map((entry) => ({ currency: entry.currency, amount: Number(entry.amount) }))
      const foreign = native.some((entry) => entry.currency.toUpperCase() !== base)
      return { id: row.store_id, name: row.name, base: Number(row.base), native: foreign ? native : [] }
    })
}
