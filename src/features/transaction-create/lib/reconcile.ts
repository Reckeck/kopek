import { decimalCmp, decimalSub } from '@/shared/lib/decimal'

/**
 * How a reconcile writes the difference (board «Сверить баланс», 1025156 / 389343): as a spend or
 * an income with no category, which the budget sees (`record`), or as a correction that only puts
 * the balance right (`adjust`).
 */
export type ReconcileWay = 'record' | 'adjust'

/** `actual − before`: negative when less money is there than the ledger says; `null` for a bad number. */
export function reconcileDiff(before: string, actual: string): string | null {
  if (!actual.trim()) return null
  return decimalSub(actual, before)
}

/** The balance a reconcile checks: the line in `currency`, else the first one; an empty account holds 0 of `currency`. */
export function reconcileLine(lines: AdjustmentLine[], currency: string): Pick<AdjustmentLine, 'asset' | 'before'> {
  const own = lines.find((line) => line.asset.symbol.toLowerCase() === currency.toLowerCase()) ?? lines[0]
  if (own) return own
  const symbol = currency.toUpperCase()
  return { asset: { symbol, name: symbol, coingecko_id: null, chain: null, contract: null, quote: '' }, before: '0' }
}

const identOf = (asset: AssetRef): AssetIdent => ({
  symbol: asset.symbol,
  name: asset.name,
  coingecko_id: asset.coingecko_id,
  chain: asset.chain,
  contract: asset.contract,
})

const COMMON: TxCommonInput = {
  timestamp: '',
  comment: '',
  categories: [],
  flow_id: null,
  contact_id: null,
  price_usd: null,
  fx_override: null,
  price: null,
  price_currency: null,
}

/**
 * The operation a reconcile writes, now: a payment (less money) or a top-up (more) of the
 * difference, or an adjustment to the actual balance. `null` when there is nothing to write.
 */
export function reconcileInput(
  way: ReconcileWay,
  storeId: string,
  line: Pick<AdjustmentLine, 'asset' | 'before'>,
  actual: string,
): TransactionInput | null {
  const diff = reconcileDiff(line.before, actual)
  if (diff === null || decimalCmp(diff, '0') === 0) return null
  const asset = identOf(line.asset)
  if (way === 'adjust') return { type: 'adjustment', common: COMMON, store_id: storeId, lines: [{ asset, actual }] }
  const details: KindDetails = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }
  if (diff.startsWith('-')) {
    return {
      type: 'payment',
      common: COMMON,
      fee: null,
      store_id: storeId,
      asset,
      amount: diff.slice(1),
      to: null,
      details,
    }
  }
  return { type: 'topup', common: COMMON, fee: null, store_id: storeId, asset, amount: diff, from: null, details }
}
