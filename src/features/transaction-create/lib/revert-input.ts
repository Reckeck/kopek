import { txMeta } from '@/shared/lib/transactions'

import { identOf } from './reconcile'

const feeOf = (fee: Fee | null): FeeInput | null => (fee ? { asset: identOf(fee.asset), amount: fee.amount } : null)

/** The common part as it was stored: its moment, texts, links and price stamp. */
function commonOf(tx: Transaction, price: PriceStamp | null, propertyId: string | null): TxCommonInput {
  const meta = txMeta(tx)
  return {
    timestamp: meta.timestamp,
    comment: meta.comment,
    categories: [...meta.categories],
    flow_id: meta.flow_id,
    contact_id: meta.contact_id,
    price_usd: price?.price_usd ?? null,
    fx_override: price?.fx_override ?? null,
    price: price?.price_base ?? null,
    price_currency: price?.price_base_currency ?? null,
    ...(propertyId ? { property_id: propertyId } : {}),
    ...(meta.period ? { period: meta.period } : {}),
    ...(meta.spread ? { spread: meta.spread } : {}),
    // «По чеку» is replaced by an update, so a write-back carries it or it would be cleared.
    ...(meta.receipt ? { receipt: meta.receipt } : {}),
    // The cashback link of an income travels back the same way.
    ...(meta.cashback_for ? { cashback_for: meta.cashback_for } : {}),
    // What was bought is replaced by an update like the receipt.
    ...(meta.items?.length ? { items: meta.items } : {}),
    ...(meta.items?.length && meta.items_discount ? { items_discount: meta.items_discount } : {}),
    // An empty tax side clears one the edit added (the core keeps the stored side when none is sent, ADR 07).
    tax: meta.tax ?? {},
  }
}

/**
 * The input that writes a stored operation back as it was: «Отменить» after «Изменить» sends it to
 * `update_transaction`. Only the kinds the quick form edits (expense, income, transfer, exchange); other kinds — `null`.
 */
export function revertInput(tx: Transaction, propertyId: string | null): TransactionInput | null {
  if ('payment' in tx) {
    const { payment } = tx
    return {
      type: 'payment',
      common: commonOf(tx, payment.price, propertyId),
      store_id: payment.store_id,
      asset: identOf(payment.asset),
      amount: payment.amount,
      fee: feeOf(payment.fee),
      to: payment.to,
      details: payment.details,
    }
  }
  if ('topup' in tx) {
    const { topup } = tx
    return {
      type: 'topup',
      common: commonOf(tx, topup.price, propertyId),
      store_id: topup.store_id,
      asset: identOf(topup.asset),
      amount: topup.amount,
      fee: feeOf(topup.fee),
      from: topup.from,
      details: topup.details,
      ...(topup.parts?.length ? { parts: topup.parts } : {}),
    }
  }
  if ('transfer' in tx) {
    const { transfer } = tx
    return {
      type: 'transfer',
      common: commonOf(tx, transfer.price, propertyId),
      from: transfer.from,
      to: transfer.to,
      asset: identOf(transfer.asset),
      amount: transfer.amount,
      fee: feeOf(transfer.fee),
      network: transfer.network,
      tx_hash: transfer.tx_hash,
      debt: transfer.debt,
    }
  }
  if ('convert' in tx) {
    const { convert } = tx
    const side = (stored: ConvertSide): ConvertSideInput => ({
      account: stored.account,
      asset: identOf(stored.asset),
      amount: stored.amount,
    })
    return {
      type: 'convert',
      common: commonOf(tx, null, propertyId),
      from: side(convert.from),
      to: side(convert.to),
      fee: feeOf(convert.fee),
      rate_override: convert.rate_override,
    }
  }
  return null
}
