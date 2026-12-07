import { decimalAdd, decimalCmp, decimalSub, parseDecimal } from '@/shared/lib/decimal'
import { isFiatCode, numberFormat } from '@/shared/lib/format'
import { type FieldError, positiveAmount, required } from '@/shared/lib/form'

import { COMMON, identOf } from './reconcile'

/**
 * «Разложить по тратам» (owner 07.12): a shortfall found by a reconcile written as several spends, one per category.
 * The rows a person has not typed an amount into share what the typed ones leave, equally, in the currency's minor
 * unit, the last one taking the remainder.
 */
export interface SplitRow {
  category: string
  /** Plain decimal, in the reconcile's currency. */
  amount: string
  /** Typed by hand: kept as it is when the others are spread again. */
  manual: boolean
}

export const emptySplitRow = (): SplitRow => ({ category: '', amount: '', manual: false })

/** How many fraction digits the currency's smallest unit has: the fiat's own (₽ 2, ¥ 0), 8 for anything else. */
export function minorDigits(currency: string): number {
  if (!isFiatCode(currency)) return 8
  try {
    const format = numberFormat({ style: 'currency', currency: currency.toUpperCase() }, 'en')
    return format.resolvedOptions().maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

/** `value` in units of `10^-digits`, cut toward zero; `null` when it is not a number. */
function toMinor(value: string, digits: number): bigint | null {
  const parsed = parseDecimal(value)
  if (parsed === null) return null
  const negative = parsed.startsWith('-')
  const [whole, fraction = ''] = (negative ? parsed.slice(1) : parsed).split('.')
  const units = BigInt(whole + fraction.slice(0, digits).padEnd(digits, '0'))
  return negative ? -units : units
}

function fromMinor(units: bigint, digits: number): string {
  const negative = units < 0n
  const text = (negative ? -units : units).toString().padStart(digits + 1, '0')
  const whole = digits ? text.slice(0, -digits) : text
  const fraction = digits ? text.slice(-digits).replace(/0+$/, '') : ''
  const out = fraction ? `${whole}.${fraction}` : whole
  return negative ? `-${out}` : out
}

/** The sum of the rows' amounts; a blank or bad amount counts as 0. */
export function splitSum(rows: SplitRow[]): string {
  return rows.reduce((sum, row) => decimalAdd(sum, parseDecimal(row.amount) ?? '0') ?? sum, '0')
}

/** What is still to spread: `total` less the rows. */
export const splitRest = (total: string, rows: SplitRow[]): string => decimalSub(total, splitSum(rows)) ?? total

/**
 * The rows with `total` spread again: each row typed by hand keeps its amount, the others share what those leave,
 * equally and in whole minor units, the last of them taking the remainder. Nothing is left to share: they get 0.
 */
export function spreadSplit(total: string, rows: SplitRow[], digits: number): SplitRow[] {
  const free = rows.filter((row) => !row.manual).length
  if (!free) return rows
  const left =
    toMinor(
      splitRest(
        total,
        rows.filter((row) => row.manual),
      ),
      digits,
    ) ?? 0n
  const share = left > 0n ? left / BigInt(free) : 0n
  const last = left > 0n ? left - share * BigInt(free - 1) : 0n
  let seen = 0
  return rows.map((row) => {
    if (row.manual) return row
    seen += 1
    return { ...row, amount: fromMinor(seen === free ? last : share, digits) }
  })
}

/** Per row: a category and a positive amount; under the rows: the amounts add up to the shortfall (rule 13). */
export interface SplitErrors {
  rows: { category: FieldError; amount: FieldError }[]
  rest: FieldError
}

export function splitErrors(total: string, rows: SplitRow[]): SplitErrors {
  const rest = decimalCmp(splitRest(total, rows), '0') === 0 ? null : required(null, 'reconcileSplitRest')
  return {
    rows: rows.map((row) => ({ category: required(row.category, 'pickCategory'), amount: positiveAmount(row.amount) })),
    rest,
  }
}

/** The form's rules of the rows, flat, for `useFormValidation`: `category<N>`, `amount<N>` and `rest`. */
export function splitRules(errors: SplitErrors): Record<string, FieldError> {
  const rules: Record<string, FieldError> = { splitRest: errors.rest }
  errors.rows.forEach((row, index) => {
    rules[`splitCategory${index}`] = row.category
    rules[`splitAmount${index}`] = row.amount
  })
  return rules
}

/** One payment per row from the account, now, in the reconcile's currency, with that row's category. */
export function splitInputs(
  storeId: string,
  line: Pick<AdjustmentLine, 'asset'>,
  rows: SplitRow[],
  comment = '',
): TransactionInput[] {
  const asset = identOf(line.asset)
  const details: KindDetails = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }
  return rows.map((row) => ({
    type: 'payment',
    common: { ...COMMON, comment, categories: [row.category] },
    fee: null,
    store_id: storeId,
    asset,
    amount: row.amount.trim(),
    to: null,
    details,
  }))
}
