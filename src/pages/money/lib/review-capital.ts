/** The figures of «Капитал» (R8) as numbers; `pct` stays `null` when the capital started at zero. */
export interface CapitalFigures {
  currency: string
  start: number
  end: number
  change: number
  pct: number | null
}

/** What «К уплате» shows: the unpaid rest of the nearest tax deadline and its date (`YYYY-MM-DD`). */
export interface TaxDue {
  amount: number
  date: string
}

/** An entrepreneur: the business module is on and the tax settings name a regime — only then R8 shows taxes. */
export function isEntrepreneur(
  businessOn: boolean,
  settings: Pick<TaxSettings, 'enabled' | 'regime'> | null | undefined,
): boolean {
  return businessOn && Boolean(settings?.enabled && settings.regime !== 'none')
}

const unpaid = (deadline: TaxDeadline) => Number(deadline.amount) - Number(deadline.paid)

/**
 * «К уплате» of a period that starts on `firstDay`: the deadlines on or after it not paid in full, the nearest of
 * them by date, the rest of every deadline on that date summed; none when nothing is left to pay.
 */
export function taxDue(deadlines: readonly TaxDeadline[], firstDay: string): TaxDue | null {
  const open = deadlines.filter((deadline) => deadline.date >= firstDay && unpaid(deadline) > 0)
  if (!open.length) return null
  const date = open.map((deadline) => deadline.date).sort()[0]
  const amount = open.filter((deadline) => deadline.date === date).reduce((sum, deadline) => sum + unpaid(deadline), 0)
  return { amount, date }
}

export function capitalFigures(capital: CapitalChange): CapitalFigures {
  return {
    currency: capital.currency,
    start: Number(capital.at_start),
    end: Number(capital.at_end),
    change: Number(capital.change),
    pct: capital.change_pct === null ? null : Number(capital.change_pct),
  }
}
