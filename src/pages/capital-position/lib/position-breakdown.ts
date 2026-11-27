/**
 * «Как сложился чистый итог» of a DeFi position (boards 383915 pool, 384058 lending): the rows always add up to the
 * net result (D5). A pool: the price change against the deposit, the fees taken and still inside, the gas. A loan or a
 * stake: what accrued on the balance, the rest of the change, the gas. A figure nobody knows is `null` (a dash).
 */
export type BreakdownKey = 'accrued' | 'price' | 'feesCollected' | 'feesUncollected' | 'gas' | 'net'

export interface BreakdownRow {
  key: BreakdownKey
  value: number | null
}

const known = (value: string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value)

const minus = (left: number | null, right: number | null): number | null =>
  left === null || right === null ? null : left - right

export function positionBreakdown(position: CryptoPositionView): BreakdownRow[] {
  const change = minus(known(position.value_usd), known(position.invested_usd))
  const gas = known(position.gas_usd)
  const tail: BreakdownRow[] = [
    { key: 'gas', value: gas === null ? null : -gas },
    { key: 'net', value: known(position.net_usd) },
  ]
  if (position.kind === 'pool')
    return [
      { key: 'price', value: change },
      { key: 'feesCollected', value: known(position.fees_collected_usd) },
      { key: 'feesUncollected', value: known(position.fees_uncollected_usd) },
      ...tail,
    ]
  const accrued = known(position.accrued_usd)
  return [
    ...(accrued === null ? [] : [{ key: 'accrued' as const, value: accrued }]),
    // The accrual is already inside the value change: shown apart, never twice.
    { key: 'price', value: accrued === null ? change : minus(change, accrued) },
    ...tail,
  ]
}

/** «Против простого холда: −620 (0,98)»: the loss against holding and what a pool is worth per unit of holding. */
export function holdComparison(position: CryptoPositionView): { loss: number; ratio: number | null } | null {
  const loss = known(position.il_usd)
  if (position.kind !== 'pool' || loss === null) return null
  const ratio = known(position.il_ratio)
  return { loss, ratio: ratio === null ? null : 1 + ratio }
}

/** One side of a loan: what it is worth and how much of what («0,47 ETH»); `null` when there is no such side. */
export interface LoanSide {
  value: number | null
  amounts: { quantity: number; symbol: string }[]
}

export function loanSide(position: CryptoPositionView, direction: CryptoDirection): LoanSide | null {
  const parts = position.assets.filter((asset) => asset.direction === direction)
  if (!parts.length) return null
  const priced = parts.every((part) => part.value_usd !== undefined && part.value_usd !== null)
  return {
    value: priced ? parts.reduce((sum, part) => sum + Number(part.value_usd), 0) : null,
    amounts: parts.map((part) => ({ quantity: Number(part.quantity), symbol: part.symbol })),
  }
}
