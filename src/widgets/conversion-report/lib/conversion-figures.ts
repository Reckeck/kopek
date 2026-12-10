import { decimalAdd, decimalCmp } from '@/shared/lib/decimal'

/** The figures of one block of the report, all in `currency`. */
export interface ConversionFigures {
  currency: string
  loss: string
  cashback: string
  /** `loss - cashback`: what the conversion took in the end; negative = it gave. */
  net: string
}

/** A negative figure is a gain: the words and the colour change, the sum is read without its minus. */
export function isGain(amount: string): boolean {
  return decimalCmp(amount, '0') === -1
}

/**
 * The answer on top (card-fx D8): the net loss of the period. With one price currency it is in that currency, with
 * several only the base total exists. `null` when nothing was measured yet (all estimated or without a rate).
 */
export function headlineOf(report: ConversionReport): ConversionFigures | null {
  if (report.total.measured === 0) return null
  const [only] = report.currencies
  if (report.currencies.length === 1 && only) {
    return { currency: only.currency, loss: only.loss, cashback: only.cashback, net: only.net_loss }
  }
  return {
    currency: report.total.currency,
    loss: report.total.loss,
    cashback: report.total.cashback,
    net: report.total.net_loss,
  }
}

/** One account's line: its figures in the one price currency, or in the base currency when prices differ. */
export interface AccountLine extends ConversionFigures {
  storeId: string
}

const sum = (left: string, right: string) => decimalAdd(left, right) ?? left

/**
 * By account, dearest first. The report states them in the base currency; with one price currency the figures are
 * summed from the operations instead, so every number on the screen is in that currency.
 */
export function accountLines(report: ConversionReport): AccountLine[] {
  const [only] = report.currencies
  const lines: AccountLine[] =
    report.currencies.length === 1 && only
      ? sumByAccount(report.operations, only.currency)
      : report.by_account.map((row) => ({
          storeId: row.store_id,
          currency: report.total.currency,
          loss: row.loss,
          cashback: row.cashback,
          net: row.net_loss,
        }))
  return lines.sort((left, right) => -(decimalCmp(left.net, right.net) ?? 0))
}

function sumByAccount(operations: ConversionOperation[], currency: string): AccountLine[] {
  const lines = new Map<string, AccountLine>()
  for (const operation of operations) {
    const line = lines.get(operation.store_id) ?? {
      storeId: operation.store_id,
      currency,
      loss: '0',
      cashback: '0',
      net: '0',
    }
    if (operation.status === 'measured') {
      line.loss = sum(line.loss, operation.loss ?? '0')
      line.cashback = sum(line.cashback, operation.cashback ?? '0')
      line.net = sum(line.net, operation.net_loss ?? '0')
    }
    lines.set(operation.store_id, line)
  }
  return [...lines.values()]
}

/** What the report leaves out of its sums, as plain-word notes; only the ones that apply (card-fx D8). */
export type ConversionNote =
  | { kind: 'estimated'; count: number }
  | { kind: 'noRate'; count: number }
  | { kind: 'apart'; amount: string; currency: string }
  | { kind: 'unrated'; count: number }
  | { kind: 'unconverted'; count: number; currency: string }

export function conversionNotes(report: ConversionReport): ConversionNote[] {
  const { total } = report
  const [only] = report.currencies
  const apart =
    report.currencies.length === 1 && only
      ? { amount: only.cashback_apart, currency: only.currency }
      : { amount: total.cashback_apart, currency: total.currency }
  const notes: ConversionNote[] = []
  if (total.estimated > 0) notes.push({ kind: 'estimated', count: total.estimated })
  if (total.no_rate > 0) notes.push({ kind: 'noRate', count: total.no_rate })
  if (decimalCmp(apart.amount, '0') === 1) notes.push({ kind: 'apart', ...apart })
  if (total.cashback_unrated > 0) notes.push({ kind: 'unrated', count: total.cashback_unrated })
  if (report.currencies.length > 1 && total.unconverted > 0) {
    notes.push({ kind: 'unconverted', count: total.unconverted, currency: total.currency })
  }
  return notes
}

/** The blocks in reading order: the measured currencies, the most paid in first; one with nothing measured comes last. */
export function orderedCurrencies(currencies: readonly ConversionCurrency[]): ConversionCurrency[] {
  return [...currencies].sort(
    (left, right) =>
      Number(Boolean(right.loss_percent)) - Number(Boolean(left.loss_percent)) ||
      right.operations - left.operations ||
      left.currency.localeCompare(right.currency),
  )
}
