import { txPrincipalLegs } from '@/shared/lib/transactions'

export interface CopyAmount {
  /** Unsigned. */
  amount: string
  currency: string
}

/**
 * The sum a row shows, for «Копировать сумму»: a move or an exchange copies what came in, anything else its first
 * principal leg. `null`: no sum to copy.
 */
export function txCopyAmount(tx: Transaction): CopyAmount | null {
  const legs = txPrincipalLegs(tx)
  const received = legs.filter((leg) => Number(leg.amount) > 0)
  const leg = received.length > 0 && received.length < legs.length ? received[0] : legs[0]
  return leg ? { amount: leg.amount.replace(/^-/, ''), currency: leg.asset.symbol } : null
}
