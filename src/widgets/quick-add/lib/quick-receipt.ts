import { i18n } from '@/shared/config/i18n'
import { positiveAmount } from '@/shared/lib/form'

import type { QuickKind } from '@/features/transaction-create'

import type { QuickMore } from './quick-more'

/** What the «По чеку» field of «Ещё» needs besides the value: the paid side, the moment and its message. */
export interface ReceiptFieldContext {
  paid: string
  symbol: string
  at: string
  error?: string
}

/**
 * What is wrong in «По чеку» (said on save under the field, rule 13): an amount needs a currency, the currency
 * is not the paid asset (the core's V16), the amount is positive. Nothing typed — nothing wrong.
 */
export function receiptError(kind: QuickKind, more: QuickMore, paidSymbol: string): string | null {
  if (kind !== 'payment' || more.receiptAmount.trim() === '') return null
  const amountError = positiveAmount(more.receiptAmount)
  if (amountError) return amountError
  const currency = more.receiptCurrency.trim()
  if (!currency) return i18n.global.t('receipt.currencyRequired')
  return currency.toLowerCase() === paidSymbol.toLowerCase() ? i18n.global.t('receipt.sameCurrency') : null
}
