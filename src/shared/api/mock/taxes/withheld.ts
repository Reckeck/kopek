/** The tax withheld from an income in the mock (receipt-tax-cashback M4): mirrors `kopek-money::withheld` (V19) and the
 * withheld lines of `kopek-usecases::taxes::paid`. The booked amount stays what arrived; the tax is an annotation. */

import { decimalCmp } from '@/shared/lib/decimal'
import { txMeta } from '@/shared/lib/transactions'

import { mockCategories } from '../ledger/seed'
import { localDay } from '../analytics/flows'

const refuse = (message: string): never => {
  throw { code: 'INVALID_INPUT', message }
}

/** V19: a withheld tax sits on an income in an income category, is not negative and its percent is below 100. */
export function checkWithheld(kind: TxKind, record: { meta: TxMeta }) {
  const withheld = record.meta.tax?.withheld
  if (!withheld) return
  const group = record.meta.categories
    .map((key) => mockCategories.find((category) => category.key === key)?.group)
    .find(Boolean)
  if (kind !== 'topup' || group !== 'income') refuse('a withheld tax is for an income only')
  if ((decimalCmp(withheld.amount, '0') ?? -1) < 0) refuse('the withheld tax must not be negative')
  if (withheld.rate != null && ((decimalCmp(withheld.rate, '0') ?? -1) < 0 || decimalCmp(withheld.rate, '100') !== -1))
    refuse('the tax rate must be between 0 and 100')
}

export interface WithheldLine {
  operation: string
  day: string
  kind: PaidTaxKind
  label: string
  amount: number
  currency: string
}

const PAID_KIND: Record<WithheldKind, PaidTaxKind> = {
  income_tax: 'income_tax',
  dividend_tax: 'dividend_tax',
  other: 'other',
}

/** The «taxes paid» lines of the incomes that had a tax withheld, in the income's asset; a zero amount is no line. */
export function withheldLines(transactions: Transaction[]): WithheldLine[] {
  return transactions.flatMap((tx) => {
    if (!('topup' in tx)) return []
    const withheld = tx.topup.meta.tax?.withheld
    if (!withheld || !(Number(withheld.amount) > 0)) return []
    return [
      {
        operation: tx.topup.meta.id,
        day: localDay(txMeta(tx).timestamp),
        kind: PAID_KIND[withheld.kind],
        label: '',
        amount: Number(withheld.amount),
        currency: tx.topup.asset.symbol.toLowerCase(),
      },
    ]
  })
}
