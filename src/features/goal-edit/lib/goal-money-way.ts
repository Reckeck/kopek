/** «Отложить» puts money aside for a goal, «Вернуть» gives it back (boards 994333, 528269). */
export type GoalMoneyWay = 'put' | 'take'

/**
 * What the goal will hold after the typed sum: more when putting aside, less when giving back (the core gives back at
 * most what the goal holds, so never under zero). `null` until a sum is typed or while the saved amount is unknown.
 */
export function goalAfter(way: GoalMoneyWay, saved: string | null, typed: number): number | null {
  if (!(typed > 0) || saved === null) return null
  const held = Number(saved)
  return way === 'put' ? held + typed : Math.max(0, held - typed)
}

/**
 * The currencies a goal can be topped up in, lowercase: its targets by currency (budget rework W5), else its own; a
 * currency it already holds without a target is not offered for more.
 */
export function topUpCurrencies(
  goal: Pick<Goal, 'currency' | 'parts'>,
  held: readonly Pick<PartProgress, 'currency' | 'target'>[] = [],
): string[] {
  const targets = (goal.parts ?? []).map((part) => part.currency.toLowerCase())
  const own = targets.length ? targets : [goal.currency.toLowerCase()]
  const extra = held.filter((part) => part.target !== null).map((part) => part.currency.toLowerCase())
  return [...new Set([...own, ...extra])]
}

/**
 * The accounts a sum in `currency` can be put aside on: the core takes it from the account's own balance of that
 * currency, so only accounts that hold it are offered.
 */
export function accountsHolding<Node extends Pick<StoreTreeNode, 'store' | 'balances'>>(
  nodes: readonly Node[],
  currency: string,
): Node[] {
  const code = currency.toLowerCase()
  return nodes.filter((node) => node.balances.some((balance) => balance.asset.symbol.toLowerCase() === code))
}
