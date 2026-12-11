import { type MoneyFlow, flowOfAmount } from '@/shared/lib/money-flow'

import { legAmount } from './op-view'

/** D7: ink out, green in; the legs of an exchange or a swap are muted without a sign (as `txLegFlow`). */
export function legFlowOf(row: Pick<CryptoOpRow, 'flow_id' | 'kind'>): (leg: CryptoOpLeg) => MoneyFlow {
  const exchange = Boolean(row.flow_id) || row.kind === 'swap'
  return (leg) => (exchange ? 'move' : flowOfAmount(legAmount(leg)))
}
