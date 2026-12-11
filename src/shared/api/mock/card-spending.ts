/**
 * A card purchase as the mock's budget, reports and calendar count it: a refund takes its money back off spending.
 * The module fills `read` (`card-payments.ts`); the contexts only ask, so they do not import the module back.
 */
export interface CardSpending {
  tx: Transaction
  refund: boolean
}

export const cardSpending: { read: () => CardSpending[] } = { read: () => [] }
