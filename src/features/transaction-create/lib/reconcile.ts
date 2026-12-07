import { fiatRef, tickerRef } from '@/shared/lib/asset-ref'
import { decimalCmp, decimalSub } from '@/shared/lib/decimal'
import { isFiatCode } from '@/shared/lib/format'

/**
 * How a reconcile writes the difference (board «Сверить баланс», 1025156 / 389343): as a spend or
 * an income with no category, which the budget sees (`record`), or as a correction that only puts
 * the balance right (`adjust`), or a shortfall laid out as several spends by category (`split`,
 * `reconcile-split.ts`).
 */
export type ReconcileWay = 'record' | 'adjust' | 'split'

/** `actual − before`: negative when less money is there than the ledger says; `null` for a bad number. */
export function reconcileDiff(before: string, actual: string): string | null {
  if (!actual.trim()) return null
  return decimalSub(actual, before)
}

/** The balance a reconcile checks: the line in `currency`, else the first one; an empty account holds 0 of `currency`. */
export function reconcileLine(lines: AdjustmentLine[], currency: string): Pick<AdjustmentLine, 'asset' | 'before'> {
  const own = lines.find((line) => line.asset.symbol.toLowerCase() === currency.toLowerCase()) ?? lines[0]
  if (own) return own
  // An empty account: its currency as a fiat asset when it is one — a bare ticker (no chain) is not fiat to the
  // core, and a card or cash account refuses it («cash and bank accounts hold only fiat»).
  return { asset: isFiatCode(currency) ? fiatRef(currency) : tickerRef(currency), before: '0' }
}

/**
 * The currencies a reconcile can check on an account (lower case): what it holds, its own currency first when held;
 * an empty account offers its own currency only.
 */
export function reconcileCurrencies(lines: AdjustmentLine[], currency: string): string[] {
  const own = currency.toLowerCase()
  const held = lines.map((line) => line.asset.symbol.toLowerCase())
  if (held.length === 0) return own ? [own] : []
  return [...new Set(held.includes(own) ? [own, ...held] : held)]
}

/** The currency a reconcile checks: the one picked when the account holds it, else the first it offers. */
export const reconcileCurrency = (offered: string[], picked: string): string =>
  offered.includes(picked.toLowerCase()) ? picked.toLowerCase() : (offered[0] ?? picked.toLowerCase())

export const identOf = (asset: AssetRef): AssetIdent => ({
  symbol: asset.symbol,
  name: asset.name,
  coingecko_id: asset.coingecko_id,
  chain: asset.chain,
  contract: asset.contract,
})

/** The built-in «Другое» categories a reconcile writes its difference to (`crates/model/src/category.rs`). */
export const RECONCILE_SPEND_CATEGORY = 'other'
export const RECONCILE_INCOME_CATEGORY = 'income_other'

export const COMMON: TxCommonInput = {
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
  // The core asks every income and spend for a category («choose a category»): the built-in «Другое» of each side.
  if (diff.startsWith('-')) {
    return {
      type: 'payment',
      common: { ...COMMON, categories: [RECONCILE_SPEND_CATEGORY] },
      fee: null,
      store_id: storeId,
      asset,
      amount: diff.slice(1),
      to: null,
      details,
    }
  }
  return {
    type: 'topup',
    common: { ...COMMON, categories: [RECONCILE_INCOME_CATEGORY] },
    fee: null,
    store_id: storeId,
    asset,
    amount: diff,
    from: null,
    details,
  }
}
