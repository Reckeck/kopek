import { isCardOperation } from '@/entities/crypto-tx'

/** What the user can do with the purchase of an operation. */
export interface PurchaseOffer {
  /** `attach` a purchase to a plain outgoing move, `change` the one it has. */
  edit: 'attach' | 'change' | null
  /** `remove` a purchase the user attached; `reset` the user's own words over a purchase the card described. */
  drop: 'remove' | 'reset' | null
}

/** The actions of an operation, the same for its card and its row's menu: the core says both what it can take and what is attached. */
export function purchaseOffer(row: Pick<CryptoOpRow, 'id' | 'purchase' | 'can_attach'>): PurchaseOffer {
  return {
    edit: row.purchase ? 'change' : row.can_attach ? 'attach' : null,
    drop: row.purchase?.attached ? (isCardOperation(row.id) ? 'reset' : 'remove') : null,
  }
}
