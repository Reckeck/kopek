/** The operation that books a new account's opening balance, like the backend's `opening_tx`. */

/**
 * A top-up in the service category; on a liability the amount is what is owed today, typed as a
 * positive number and booked as a payment, so the loan's balance is negative.
 */
export function mockOpeningInput(kind: StoreKind, storeId: string, opening: OpeningBalance): TransactionInput {
  const { quote: _quote, ...asset } = opening.asset
  const shared = {
    common: {
      timestamp: opening.at || new Date().toISOString(),
      comment: 'Opening balance',
      categories: ['opening_balance'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
    },
    store_id: storeId,
    asset,
    amount: opening.amount,
    fee: null,
    details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
  }
  return kind === 'liability' ? { type: 'payment', ...shared, to: null } : { type: 'topup', ...shared, from: null }
}
