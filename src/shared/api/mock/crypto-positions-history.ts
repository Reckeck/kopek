/**
 * The mock of `crypto_positions_value_history`, by the same rule as the core
 * (`crates/cryptotrack/src/service/position_series.rs`, `usecases/cryptotrack/position_history.rs`).
 *
 * One position: a point after each deposit or withdrawal (the principal still in, which is what the position held
 * then at the prices of its day), and a last point that is the value now — or a real zero on the day a closed one
 * was closed — replacing any earlier point of that moment. A position whose prices are unknown (the PEPE pool) has
 * no point: a gap, never a zero. All positions: at every moment any of them has a point, the sum of what each held
 * then; one that has not started adds nothing, one that has ended keeps its final value.
 */

interface Move {
  at: string
  /** Positive goes into the position, negative comes back out (USD at the price of that day). */
  usd: number
}

const MOVES: Record<string, Move[]> = {
  'uniswap-v3|ethereum|123456': [{ at: '2026-03-01T10:00:00Z', usd: 4000 }],
  'aave-v3|ethereum|usdc-eth': [
    { at: '2026-03-01T10:00:00Z', usd: 3000 },
    { at: '2026-04-15T09:30:00Z', usd: 2000 },
  ],
  'lido|ethereum|steth': [
    { at: '2026-03-01T10:00:00Z', usd: 5000 },
    { at: '2026-05-20T12:10:00Z', usd: 3000 },
  ],
  'uniswap-v4|ethereum|7788': [{ at: '2026-06-01T10:00:00Z', usd: 3800 }],
  'uniswap-v3|ethereum|99001': [
    { at: '2026-01-12T10:00:00Z', usd: 1000 },
    { at: '2026-04-30T18:20:00Z', usd: -1310.5 },
  ],
}

interface Reading {
  at: string
  value: number
  invested: number
}

function seriesOf(position: CryptoPositionView, now: string): Reading[] {
  // No price for the position's tokens: nothing can be valued on any day.
  if (position.value_usd === undefined) return []
  let held = 0
  const points: Reading[] = (MOVES[position.id] ?? []).map((move) => {
    held += move.usd
    return { at: move.at, value: held, invested: held }
  })
  const closed = position.status === 'closed'
  const at = closed ? (position.closed_at ?? points.at(-1)?.at) : now
  if (!at) return points
  const closing = {
    at,
    value: Number(position.value_usd),
    invested: Number(position.invested_usd ?? points.at(-1)?.invested ?? 0),
  }
  return [...points.filter((point) => point.at < closing.at), closing]
}

function combine(series: Reading[][]): CryptoPositionValuePoint[] {
  const moments = [...new Set(series.flatMap((points) => points.map((point) => point.at)))].sort()
  return moments.map((at) => {
    let value = 0
    let invested = 0
    for (const points of series) {
      const known = points.filter((point) => point.at <= at).at(-1)
      if (known) {
        value += known.value
        invested += known.invested
      }
    }
    return { at, value_usd: String(value), invested_usd: String(invested) }
  })
}

/** The series of one position (its id) or, with none, of all of them. */
export function positionsValueHistory(positions: CryptoPositionView[], positionId: string | undefined, now: string) {
  return combine(
    positions
      .filter((position) => !positionId || position.id === positionId)
      .map((position) => seriesOf(position, now)),
  )
}
