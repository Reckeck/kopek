/** «Копилки» (budget rework W5b): a pot of `list_savings` in the words and lines the list draws. */

export type PotStatus =
  | { kind: 'fund'; months: number; target: number }
  | { kind: 'target'; pct: number; deadline: { month: number; year: number } | null }
  | { kind: 'plain' }

export interface PotLine {
  /** Lowercase code. */
  currency: string
  saved: string
  target: string | null
  /** 0..100 for the bar; `null` when the currency has no target. */
  pct: number | null
  /** A line of the goal that is the fund, under the fund's own line. */
  goal: boolean
}

const clamp = (percent: number) => Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0))

/** The fund reads in months, a pot with a target in percent and its date, a pot without one has no status figure. */
export function potStatus(
  pot: Pick<SavingsPot, 'kind' | 'pct' | 'deadline' | 'months_covered' | 'target_months'>,
): PotStatus {
  if (pot.kind === 'fund')
    return { kind: 'fund', months: Number(pot.months_covered ?? 0), target: pot.target_months ?? 0 }
  if (pot.pct === null) return { kind: 'plain' }
  const match = pot.deadline?.match(/^(\d{4})-(\d{2})/)
  return {
    kind: 'target',
    pct: Math.round(Number(pot.pct)),
    deadline: match ? { year: Number(match[1]), month: Number(match[2]) } : null,
  }
}

/**
 * One line per currency the pot holds or aims at. The fund is one line in the budget currency: its accounts are
 * valued together against the months it aims at; a fund that is also a goal (`id`) adds that goal's targets.
 */
export function potLines(
  pot: Pick<SavingsPot, 'kind' | 'total' | 'target_total' | 'pct' | 'balances'> & { id?: string | null },
  budgetCurrency: string,
): PotLine[] {
  const parts =
    pot.kind === 'fund' ? pot.balances.filter((part) => Boolean(pot.id) && part.target !== null) : pot.balances
  const own: PotLine[] =
    pot.kind === 'fund'
      ? [
          {
            currency: budgetCurrency.toLowerCase(),
            saved: pot.total,
            target: pot.target_total,
            pct: pot.pct === null ? null : clamp(Number(pot.pct)),
            goal: false,
          },
        ]
      : []
  return own.concat(
    parts.map((part) => ({
      currency: part.currency,
      saved: part.saved,
      target: part.target,
      pct: part.pct === null ? null : clamp(Number(part.pct)),
      goal: pot.kind === 'fund',
    })),
  )
}

/** The goal behind a pot's actions (top up, its own screen): a goal, or the goal that is the fund. */
export const potGoalId = (pot: Pick<SavingsPot, 'kind' | 'id'>): string | null =>
  pot.kind === 'envelope' ? null : pot.id

/** The currencies a goal's pot can be topped up in: its targets, then whatever else it already holds. */
export const potCurrencies = (pot: Pick<SavingsPot, 'balances'>): string[] => pot.balances.map((part) => part.currency)

/** The account a currency of the pot is kept on, when something was put there already. */
export const placeOf = (pot: Pick<SavingsPot, 'balances'> | null, currency: string): string | null =>
  pot?.balances.find((part) => part.currency === currency.toLowerCase())?.places[0]?.store_id ?? null
