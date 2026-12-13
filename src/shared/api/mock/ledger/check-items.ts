/** The receipt (V16) and what was bought (purchase-items W1.2) in the mock, as `kopek-money` checks them. */

import { checkItemProducts } from '../products'

/** W1.2: lines on a payment only, at most 100, positive prices, names up to 200, the sum not above the price. */
export function checkItems(kind: TxKind, record: { meta: TxMeta; amount: string }) {
  const items = record.meta.items ?? []
  if (!items.length) return
  const refuse = (message: string) => {
    throw { code: 'INVALID_INPUT', message }
  }
  if (kind !== 'payment') refuse('what was bought is for an expense only')
  if (items.length > 100) refuse('too many lines in one purchase')
  if (items.some((item) => !(Number(item.price) > 0))) refuse('the price of a line must be positive')
  if (items.some((item) => item.title.trim().length > 200)) refuse('the name of a line is too long')
  const total = Number(record.meta.receipt?.amount ?? record.amount)
  const sum = items.reduce((acc, item) => acc + Number(item.price), 0)
  if (sum - total > 1e-9) refuse('the lines cost more than the purchase')
  checkItemProducts(items)
}

/** V16: a receipt amount is for a payment, positive, in another currency than the paid asset. */
export function checkReceipt(kind: TxKind, record: { meta: TxMeta }) {
  const receipt = record.meta.receipt
  if (!receipt) return
  const refuse = (message: string) => {
    throw { code: 'INVALID_INPUT', message }
  }
  if (kind !== 'payment') refuse('the receipt amount is for a payment only')
  if (!(Number(receipt.amount) > 0)) refuse('the receipt amount must be positive')
  if (!receipt.currency.trim()) refuse('choose the currency of the receipt')
  const paid = (record as unknown as { asset: AssetRef }).asset
  if (receipt.currency.trim().toLowerCase() === paid.symbol.toLowerCase()) {
    refuse('the receipt is in the paid currency: leave the receipt amount empty')
  }
}
