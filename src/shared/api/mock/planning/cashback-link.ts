/** The link of a cashback to its purchase in the mock (receipt-tax-cashback D8): `crates/money/src/cashback/link.rs`. */

import { txId, txMeta } from '@/shared/lib/transactions'

export const CASHBACK_CATEGORY = 'cashback'

/** The one switch of open question Q1: does a still-expected cashback already reduce the purchase? Mirrors the core. */
export const EXPECTED_REDUCES_EXPENSE = false

const isPayment = (tx: Transaction) => 'payment' in tx

/** The payment `id`, if it is one. */
export function purchaseOf(transactions: readonly Transaction[], id: string): Transaction | undefined {
  return transactions.find((tx) => txId(tx) === id && isPayment(tx))
}

/** The incomes that are the cashback of purchase `id`; a link to a missing or non-payment purchase is no link. */
export function linkedIncomes(transactions: readonly Transaction[], id: string): Transaction[] {
  if (!purchaseOf(transactions, id)) return []
  return transactions.filter((tx) => 'topup' in tx && txMeta(tx).cashback_for === id)
}

/** An income netted against its purchase (so not income twice): linked to an existing payment. */
export function isNettedCashback(transactions: readonly Transaction[], tx: Transaction): boolean {
  const purchase = 'topup' in tx ? txMeta(tx).cashback_for : undefined
  return Boolean(purchase && purchaseOf(transactions, purchase))
}

/** The open expected items awaiting the cashback of purchase `id`. */
export function awaitedFor(expected: readonly ExpectedItem[], id: string): ExpectedItem[] {
  return expected.filter(
    (item) => (item.state === 'planned' || item.state === 'in_transit') && item.purchase_tx_id === id,
  )
}

/** The rule that applies to a store: its own, else the nearest parent's. */
export function ruleOwnerOf(stores: readonly Store[], storeId: string): Store | undefined {
  let current = stores.find((store) => store.id === storeId)
  for (let depth = 0; current && depth < 8; depth += 1) {
    if (current.cashback) return current
    const parent: string | null | undefined = current.parent_id
    current = parent ? stores.find((store) => store.id === parent) : undefined
  }
  return undefined
}

/** A purchase that goes takes the cashback still awaited for it along (cancelled); an arrived one stays, unlinked. */
export function cancelAwaitedCashback(expected: ExpectedItem[], purchaseId: string) {
  for (const item of awaitedFor(expected, purchaseId)) item.state = 'cancelled'
}

/** The arrived cashback of a purchase in USD at its own price (receipt-tax-cashback D10); expected does not count (Q1). */
export function cashbackBackUsd(
  transactions: readonly Transaction[],
  priceOf: (symbol: string) => number | undefined,
  purchase: Transaction,
): number {
  return linkedIncomes(transactions, txId(purchase)).reduce(
    (sum, income) =>
      'topup' in income ? sum + Number(income.topup.amount) * (priceOf(income.topup.asset.symbol) || 0) : sum,
    0,
  )
}

/** An edit form has no field for the cashback link (the core's `patched`): the stored link stays unless one is sent. */
export function keepCashbackLink(next: Transaction, stored: Transaction, sent: string | null | undefined) {
  const link = txMeta(stored).cashback_for
  if (!sent && link) txMeta(next).cashback_for = link
}
