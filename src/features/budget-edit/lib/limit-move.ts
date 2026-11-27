/** A limit offered as the source of a move: its status and the name the sheet shows. */
export interface LimitCandidate {
  status: BudgetStatus
  name: string
}

/** A move of limit between two categories: `amount` leaves `from` and joins `to`, in their one currency. */
export interface LimitMove {
  from: Budget
  to: Budget
  amount: number
}

const monthly = (budget: Budget) => budget.active && budget.period === 'month' && budget.target !== 'total'

/**
 * «Перенести 1 800 ₽ из «Транспорт»» (board 475736): the monthly limit of another target, in the same currency, with
 * the most left — enough to cover `amount`. `null` when none has that much left.
 */
export function pickDonor(
  candidates: readonly LimitCandidate[],
  target: Budget,
  amount: number,
): LimitCandidate | null {
  const fits = candidates.filter(
    ({ status }) =>
      status.budget.id !== target.id &&
      monthly(status.budget) &&
      status.budget.currency === target.currency &&
      Number(status.remaining) >= amount,
  )
  return fits.reduce<LimitCandidate | null>(
    (best, candidate) =>
      !best || Number(candidate.status.remaining) > Number(best.status.remaining) ? candidate : best,
    null,
  )
}

/** The two limits after a move: the source less `amount`, the target plus it. */
export function movedLimits(move: LimitMove): { from: string; to: string } {
  return {
    from: String(Number(move.from.limit) - move.amount),
    to: String(Number(move.to.limit) + move.amount),
  }
}
