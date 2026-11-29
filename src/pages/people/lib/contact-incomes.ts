/** «Доходы от ООО Ромашка» (Q76): how many incomes the contact paid and, when all in one currency, their sum. */
export interface ContactIncomes {
  count: number
  amount: string | null
  currency: string | null
}

/** `items` are the read incomes (`topup`), `total` how many there are in all. */
export function contactIncomes(items: readonly Transaction[], total: number): ContactIncomes {
  const bodies = items.flatMap((tx) => ('topup' in tx ? [tx.topup] : []))
  const currencies = new Set(bodies.map((body) => body.asset.symbol))
  const [currency] = currencies
  if (!bodies.length || currencies.size !== 1 || bodies.length !== total)
    return { count: total, amount: null, currency: null }
  const cents = bodies.reduce((sum, body) => sum + Math.round(Number(body.amount) * 100), 0)
  return { count: total, amount: String(cents / 100), currency: currency ?? null }
}
