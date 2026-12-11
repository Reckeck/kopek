import { decimalAdd, decimalMul, decimalShare, parseDecimal } from '@/shared/lib/decimal'
import type { QuickFormState } from './quick-form'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { isStablecoin } from '@/shared/lib/stablecoin'

const SIGNIFICANT_DIGITS = 6

/** A fiat and a stablecoin are proposed to cents; any other asset to six significant digits. */
const toCents = (asset: Pick<AssetRef, 'chain' | 'symbol'> | null | undefined): boolean =>
  !asset || asset.chain === 'fiat' || isStablecoin(asset)

/**
 * The «Списано» proposal (card-fx D3): the price ÷ the market rate of the day × (1 + fee %), rounded for the asset.
 * `rate` is price-currency units per one unit of the paid asset. `null` while the price or the rate is missing:
 * no proposal, no guess.
 */
export function proposeCharge(
  price: string,
  rate: string | null,
  feePercent: string | null | undefined,
  asset: Pick<AssetRef, 'chain' | 'symbol'> | null | undefined,
): string | null {
  if (!rate || !(Number(price) > 0)) return null
  const fee = feePercent && parseDecimal(feePercent) ? feePercent : '0'
  const factor = decimalAdd('1', decimalShare(fee, '1', '100', 8) ?? '0')
  const fair = decimalShare(price, '1', rate, 14)
  const scaled = fair && factor ? decimalMul(fair, factor) : null
  if (!scaled) return null
  if (toCents(asset)) return decimalShare(scaled, '1', '1', 2)
  return String(Number(Number(scaled).toPrecision(SIGNIFICANT_DIGITS)))
}

/** «Оплата в другой валюте» of an account: its own setting, else the nearest parent's (as the core reads it). */
export function foreignSpendOf(tree: StoreTreeNode[] | undefined, storeId: string): ForeignSpend | null {
  const stores = flattenStoreTree(tree ?? []).map((node) => node.store)
  let current = stores.find((store) => store.id === storeId)
  for (let depth = 0; current && depth < 8; depth += 1) {
    if (current.foreign_spend) return current.foreign_spend
    const parent: string | null | undefined = current.parent_id
    current = parent ? stores.find((store) => store.id === parent) : undefined
  }
  return null
}

/** Whether the form is a payment entered by its price in another currency (card-fx D2). */
export const isForeignPayment = (form: Pick<QuickFormState, 'kind' | 'priceCode'>) =>
  form.kind === 'payment' && form.priceCode !== ''

/** What left the account: the charge of a foreign payment, else the amount itself. */
export const paidAmount = (form: Pick<QuickFormState, 'kind' | 'priceCode' | 'amount' | 'charged'>) =>
  isForeignPayment(form) ? form.charged : form.amount

/** The receipt a foreign payment writes: the price, flagged an estimate while the charge is the untouched proposal. */
export function foreignReceipt(form: QuickFormState): ReceiptAmount | null {
  if (!isForeignPayment(form)) return null
  const receipt: ReceiptAmount = { amount: form.amount.trim(), currency: form.priceCode.trim().toLowerCase() }
  return form.chargedOwn ? receipt : { ...receipt, estimated: true }
}
