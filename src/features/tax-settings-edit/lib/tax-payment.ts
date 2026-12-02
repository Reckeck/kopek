/**
 * A tax payment is an expense tagged with what it pays (v35-q6): the deadline's kind, the year and, for an advance or an
 * НПД month, its part. «Оплатил» on Home opens the quick add with this tag.
 */
const PAYMENT_KIND = { npd_month: 'npd', personal_filing: 'ndfl', personal_payment: 'ndfl' } as const

export function paymentTagOf(deadline: TaxDeadline, year: number): TaxPayment {
  const kind = PAYMENT_KIND[deadline.kind as keyof typeof PAYMENT_KIND] ?? (deadline.kind as TaxPaymentKind)
  return { kind, year, ...(deadline.part ? { part: deadline.part } : {}) }
}

/** The nearest deadline from `today` with something left to pay, and whether the set-aside money covers the ones up to it. */
export function nearestDeadline(
  deadlines: TaxDeadline[],
  setAside: number,
  today: string,
): { deadline: TaxDeadline; left: number; reserved: boolean } | null {
  let rest = setAside
  for (const deadline of [...deadlines].sort((left, right) => left.date.localeCompare(right.date))) {
    const left = Math.max(0, Number(deadline.amount) - Number(deadline.paid))
    if (left === 0) continue
    const reserved = rest >= left
    rest = Math.max(0, rest - left)
    if (deadline.date >= today) return { deadline, left, reserved }
  }
  return null
}

/** The deadlines still to pay from `today`, the earliest first, with what is left of each (the payments calendar, T135). */
export function openDeadlines(deadlines: TaxDeadline[], today: string): { deadline: TaxDeadline; left: number }[] {
  return [...deadlines]
    .map((deadline) => ({ deadline, left: Math.max(0, Number(deadline.amount) - Number(deadline.paid)) }))
    .filter((line) => line.left > 0 && line.deadline.date >= today)
    .sort((left, right) => left.deadline.date.localeCompare(right.deadline.date))
}
