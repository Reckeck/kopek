import { protocolLabel } from '@/entities/crypto-position'

/**
 * The overview column of «DeFi-позиции» (owner, 27.11: the board 1020853 leaves it empty): which positions the chips
 * keep, how the value splits by protocol, and what the positions earn — the rate weighted by what went in, the fees,
 * the gas, the best and the worst one. Figures nobody knows are left out of the sums, never counted as zero.
 */
export type KindFilter = 'all' | CryptoPositionKind

export interface PositionFilter {
  kind: KindFilter
  /** `null`: every network. */
  chain: Chain | null
  closed: boolean
}

export const ALL_POSITIONS: PositionFilter = { kind: 'all', chain: null, closed: false }

export function filterPositions(
  positions: readonly CryptoPositionView[],
  filter: PositionFilter,
): CryptoPositionView[] {
  return positions.filter(
    (position) =>
      (filter.kind === 'all' || position.kind === filter.kind) &&
      (filter.chain === null || position.chain === filter.chain),
  )
}

/** The kinds and networks present: a chip for each, only when there is more than one to choose from. */
export function filterChoices(positions: readonly CryptoPositionView[]): {
  kinds: CryptoPositionKind[]
  chains: Chain[]
} {
  const order: CryptoPositionKind[] = ['pool', 'lending', 'staking']
  const kinds = order.filter((kind) => positions.some((position) => position.kind === kind))
  const chains = [...new Set(positions.map((position) => position.chain))]
  return { kinds: kinds.length > 1 ? kinds : [], chains: chains.length > 1 ? chains : [] }
}

export interface ProtocolShare {
  key: string
  label: string
  value: number
  /** Percent of the open positions' known value. */
  pct: number
}

/** The most protocols the strip names; the rest join «Другие». */
const SHARE_LIMIT = 4

/** The open positions' value by protocol, biggest first. */
export function protocolShares(positions: readonly CryptoPositionView[]): ProtocolShare[] {
  const byProtocol = new Map<string, number>()
  for (const position of positions) {
    const value = Number(position.value_usd ?? 0)
    if (position.status !== 'open' || !(value > 0)) continue
    const key = position.protocol.split('-')[0] ?? position.protocol
    byProtocol.set(key, (byProtocol.get(key) ?? 0) + value)
  }
  const total = [...byProtocol.values()].reduce((sum, value) => sum + value, 0)
  if (total <= 0) return []
  const sorted = [...byProtocol.entries()].sort((left, right) => right[1] - left[1])
  const named = sorted.slice(0, SHARE_LIMIT).map(([key, value]) => ({ key, label: protocolLabel(key), value }))
  const rest = sorted.slice(SHARE_LIMIT).reduce((sum, [, value]) => sum + value, 0)
  const shares = rest > 0 ? [...named, { key: 'other', label: '', value: rest }] : named
  return shares.map((share) => ({ ...share, pct: (share.value / total) * 100 }))
}

export interface PositionYield {
  /** Simple annual rate weighted by what was put in, percent; `null` when no position reports one. */
  apr: number | null
  fees: number
  accrued: number
  gas: number
  best: CryptoPositionView | null
  worst: CryptoPositionView | null
}

const num = (value: string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value)

export function positionYield(positions: readonly CryptoPositionView[]): PositionYield {
  let weighted = 0
  let base = 0
  let fees = 0
  let accrued = 0
  let gas = 0
  for (const position of positions) {
    const apr = num(position.apr)
    const putIn = num(position.put_in_usd)
    if (apr !== null && putIn !== null && putIn > 0 && position.status === 'open') {
      weighted += apr * putIn
      base += putIn
    }
    fees += (num(position.fees_collected_usd) ?? 0) + (num(position.fees_uncollected_usd) ?? 0)
    accrued += num(position.accrued_usd) ?? 0
    gas += num(position.gas_usd) ?? 0
  }
  const ranked = positions
    .filter((position) => num(position.net_usd) !== null)
    .sort((left, right) => Number(right.net_usd) - Number(left.net_usd))
  const best = ranked[0] ?? null
  const worst = ranked.length > 1 ? (ranked.at(-1) ?? null) : null
  return { apr: base > 0 ? (weighted / base) * 100 : null, fees, accrued, gas, best, worst }
}
