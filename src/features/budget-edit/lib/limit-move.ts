import { decimalAdd, decimalCmp, decimalSub } from '@/shared/lib/decimal'

/** A limit offered as the source of a move: its status and the name the sheet shows. */
export interface LimitCandidate {
  status: BudgetStatus
  name: string
}

/** A move of limit between two categories: `amount` (a decimal string) leaves `from` and joins `to`, in their one currency. */
export interface LimitMove {
  from: Budget
  to: Budget
  amount: string
}

const monthly = (budget: Budget) => budget.active && budget.period === 'month' && budget.target !== 'total'
const atLeast = (left: string, right: string) => (decimalCmp(left, right) ?? -1) >= 0

/**
 * «Перенести 1 800 ₽ из «Транспорт»» (board 475736): the monthly limit of another target, in the same currency, with
 * the most left — enough to cover `amount`, and a limit that stays positive after it (the core refuses a zero limit).
 * `null` when none has that much left.
 */
export function pickDonor(
  candidates: readonly LimitCandidate[],
  target: Budget,
  amount: string,
): LimitCandidate | null {
  const fits = candidates.filter(
    ({ status }) =>
      status.budget.id !== target.id &&
      monthly(status.budget) &&
      status.budget.currency === target.currency &&
      atLeast(status.remaining, amount) &&
      decimalCmp(status.budget.limit, amount) === 1,
  )
  return fits.reduce<LimitCandidate | null>(
    (best, candidate) =>
      !best || decimalCmp(candidate.status.remaining, best.status.remaining) === 1 ? candidate : best,
    null,
  )
}

/** The two limits after a move: the source less `amount`, the target plus it. */
export function movedLimits(move: LimitMove): { from: string; to: string } {
  return {
    from: decimalSub(move.from.limit, move.amount) ?? move.from.limit,
    to: decimalAdd(move.to.limit, move.amount) ?? move.to.limit,
  }
}
