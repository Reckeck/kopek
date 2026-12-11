import { isCardOperation } from '@/entities/crypto-tx'

/** What the user can do with the purchase of an operation. */
export interface PurchaseOffer {
  /** `attach` a purchase to a plain outgoing move, `change` the one it has. */
  edit: 'attach' | 'change' | null
  /** `remove` a purchase the user attached; `reset` the user's own words over a purchase the card described. */
  drop: 'remove' | 'reset' | null
}

/**
 * The actions of an operation, the same for its card and its row's menu. The card knows everything (`detail`); a row
 * judges by itself: a plain transfer that only sends coins out and is not the module's own entry can take a purchase
 * (a move to the user's own account is told apart only when the form opens).
 */
export function purchaseOffer(
  row: CryptoOpRow,
  detail?: Pick<CryptoOperationDetail, 'purchase' | 'attached' | 'can_attach'>,
): PurchaseOffer {
  const described = isCardOperation(row.id)
  if (detail) {
    return {
      edit: detail.purchase ? 'change' : detail.can_attach ? 'attach' : null,
      drop: detail.attached ? (described ? 'reset' : 'remove') : null,
    }
  }
  if (row.purchase) return { edit: 'change', drop: described ? null : 'remove' }
  const outgoing =
    row.kind === 'transfer' && !row.own_entry && row.legs.length > 0 && row.legs.every((leg) => leg.direction === 'out')
  return { edit: outgoing ? 'attach' : null, drop: null }
}
