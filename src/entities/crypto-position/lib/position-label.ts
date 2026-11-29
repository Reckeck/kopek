/** A protocol's key as people write it: `aave-v3` → «Aave v3», `lido` → «Lido». */
export function protocolLabel(protocol: string): string {
  const words = protocol.split('-').filter(Boolean)
  return words.map((word, index) => (index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word)).join(' ')
}

/** The row title of a position (boards 441684, 1020853): «Aave v3 · USDC». */
export const positionTitle = (position: Pick<CryptoPositionView, 'protocol' | 'name'>): string =>
  `${protocolLabel(position.protocol)} · ${position.name}`

/** What the open positions add up to: the net result, what went in and what they are worth now (USD, known figures only). */
export interface PositionResult {
  net: number
  invested: number
  value: number
}

export function positionResult(positions: readonly CryptoPositionView[]): PositionResult {
  return positions
    .filter((position) => position.status === 'open')
    .reduce<PositionResult>(
      (sum, position) => ({
        net: sum.net + Number(position.net_usd ?? 0),
        invested: sum.invested + Number(position.invested_usd ?? 0),
        value: sum.value + Number(position.value_usd ?? 0),
      }),
      { net: 0, invested: 0, value: 0 },
    )
}
