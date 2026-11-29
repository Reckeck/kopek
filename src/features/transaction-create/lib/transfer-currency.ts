/**
 * One side of a transfer for the amount's currency (Q105): a person takes or gives any currency, cash and an unbound
 * bank account hold `codes` and take any fiat, a bound card or pocket only its `code`.
 */
export type TransferCurrencySide =
  | { kind: 'contact' }
  | { kind: 'any'; codes: string[] }
  | { kind: 'fixed'; code: string }

/** Why a code cannot be the transfer's: the source does not hold it, or the destination takes only its own. */
export type TransferCurrencyBlock = 'from' | 'to'

export interface TransferCurrencyChoice {
  /** The codes offered in the amount's currency button; the whole fiat catalog when no side restricts it. */
  only?: string[]
  /** What the destination holds, offered first in the whole catalog. */
  preferred: string[]
  unavailable: Record<string, TransferCurrencyBlock>
}

const upper = (codes: readonly string[]) => codes.map((code) => code.toUpperCase())

/**
 * The currencies a transfer's amount may be in: what the source holds and the destination takes. Codes one side
 * lacks stay in the list, disabled with the side to blame, so the person sees why; a currency differing between
 * the two sides makes the form an exchange, which is not decided here.
 */
export function transferCurrencyChoice(from: TransferCurrencySide, to: TransferCurrencySide): TransferCurrencyChoice {
  const gives = from.kind === 'any' ? upper(from.codes) : from.kind === 'fixed' ? upper([from.code]) : null
  const takes = to.kind === 'fixed' ? upper([to.code]) : null
  const held = to.kind === 'any' ? upper(to.codes) : []
  if (!gives && !takes) return { preferred: held, unavailable: {} }
  const only = [...new Set([...(gives ?? []), ...(takes ?? []), ...held])]
  const unavailable: Record<string, TransferCurrencyBlock> = {}
  for (const code of only) {
    if (gives && !gives.includes(code)) unavailable[code] = 'from'
    else if (takes && !takes.includes(code)) unavailable[code] = 'to'
  }
  return { only, preferred: held, unavailable }
}
