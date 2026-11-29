/** What the line under an account's sum says (boards 385143, 385320, 385851). */
export type BalanceLine =
  | { kind: 'flow'; month: string; inflow: number | null; outflow: number | null }
  | { kind: 'loan'; rate: string | null; payment: string | null; dueDay: number | null }
  | null

/**
 * The line under the sum: a loan names its rate and payment («ставка 9,2 % · платёж 31 400 ₽ 28-го»); any
 * other account the current month's inflow and outflow («пришло … · ушло … в ноябре»), a side with nothing
 * moved left out, nothing at all when the month is still empty.
 */
export function balanceLine(store: Store, months: readonly StoreMonthRow[]): BalanceLine {
  const terms = store.liability
  if (terms && (terms.rate !== null || terms.monthly_payment !== null)) {
    return { kind: 'loan', rate: terms.rate, payment: terms.monthly_payment, dueDay: terms.due_day }
  }
  const current = months.at(-1)
  if (!current) return null
  const inflow = Math.abs(Number(current.inflow))
  const outflow = Math.abs(Number(current.outflow))
  if (!inflow && !outflow) return null
  return { kind: 'flow', month: current.month, inflow: inflow || null, outflow: outflow || null }
}
