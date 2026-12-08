/** The service category an opening balance is booked in: neither income nor cashback. */
const OPENING_BALANCE_CATEGORY = 'opening_balance'

/** Whether points above zero are typed: only then an opening operation is booked. */
export function hasPoints(points: string): boolean {
  return Number(points.trim().replace(',', '.')) > 0
}

/**
 * The points a programme already holds when it is added: one top-up of the programme's own points in the service
 * category, like any account's opening balance — not cashback of this month.
 */
export function openingPointsInput(store: Pick<Store, 'id' | 'name' | 'loyalty'>, points: string): TransactionInput {
  return {
    type: 'topup',
    common: {
      timestamp: null,
      comment: 'Opening balance',
      categories: [OPENING_BALANCE_CATEGORY],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
    },
    store_id: store.id,
    asset: {
      symbol: (store.loyalty?.points_symbol ?? '').trim().toUpperCase(),
      name: store.name,
      coingecko_id: null,
      chain: null,
      contract: null,
    },
    amount: points.trim().replace(',', '.'),
    fee: null,
    from: null,
    details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
  }
}
