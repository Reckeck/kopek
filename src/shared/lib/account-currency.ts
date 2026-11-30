/**
 * The currency of an automation's sum that names no asset (Q130): it is booked in its account's currency when it runs —
 * the one the account is kept in (`store.currency`, Q72), the account it leaves first, then the one it comes to; with
 * neither, `null` (the base currency). The automations list row and a scheme's «Что будет происходить» say it alike.
 */
export type StoreCurrencyOf = (id: string) => string | null | undefined

export function accountCurrency(currencyOf: StoreCurrencyOf, from: string | null, to: string | null): string | null {
  for (const id of [from, to]) {
    const currency = id ? currencyOf(id) : null
    if (currency) return currency.toLowerCase()
  }
  return null
}
