/** «Сколько заплатил налогов» in the mock (receipt-tax-cashback M3): mirrors `kopek-reports::taxes::paid` and
 * `kopek-usecases::taxes::paid`. The mock has one rate per currency, so a line is valued at today's rate, not the day's. */

import { decimalAdd, decimalCmp } from '@/shared/lib/decimal'
import { txMeta } from '@/shared/lib/transactions'

import { resolve } from '../core'
import { localDay } from '../analytics/flows'
import type { MockCommands } from '../core'
import { mockTransactions, priceOf } from '../demo'
import { mockAppSettings } from '../vault-data'
import { checkWithheld, withheldLines } from './withheld'
import type { WithheldLine } from './withheld'

/** The tax side as the core keeps it: an empty one (no field set, no purchase line) is not stored. */
export function storedTax(tax: TxTax | null | undefined): { tax?: TxTax } {
  const filled = Object.values(tax ?? {}).some(
    (value) => value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0),
  )
  return tax && filled ? { tax: { ...tax } } : {}
}

const MAX_LINES = 8
const MAX_LABEL = 60

const refuse = (message: string): never => {
  throw { code: 'INVALID_INPUT', message }
}

/** V18: the tax lines sit on a payment, are not negative, fit the receipt total and carry a short label. */
export function checkPurchaseTax(kind: TxKind, record: { meta: TxMeta }) {
  const lines = record.meta.tax?.purchase
  if (!lines?.length) return
  if (kind !== 'payment') refuse('taxes of a receipt are for a payment only')
  if (lines.length > MAX_LINES) refuse('too many tax lines on one receipt')
  const paid = (record as unknown as { amount: string }).amount
  const total = record.meta.receipt?.amount ?? paid
  let sum = '0'
  for (const line of lines) {
    const sign = decimalCmp(line.amount, '0')
    if (sign === null || sign < 0) refuse('a tax amount must not be negative')
    if (line.percent != null && decimalCmp(line.percent, '0') === -1) refuse('a tax percent must not be negative')
    if (line.label.length > MAX_LABEL) refuse('a tax label is too long')
    sum = decimalAdd(sum, line.amount) ?? sum
  }
  if (decimalCmp(sum, total) === 1) refuse('the taxes are more than the receipt total')
}

/** The checks of the tax side of an operation: the receipt's taxes (V18) and the tax withheld from an income (V19). */
export function checkTaxSide(kind: TxKind, record: { meta: TxMeta }) {
  checkPurchaseTax(kind, record)
  checkWithheld(kind, record)
}

type Line = WithheldLine

function lines(): Line[] {
  const out: Line[] = withheldLines(mockTransactions)
  for (const tx of mockTransactions) {
    if (!('payment' in tx) || !tx.payment.meta.tax) continue
    const { meta, asset, amount } = tx.payment
    const base = { operation: meta.id, day: localDay(txMeta(tx).timestamp) }
    const currency = meta.receipt?.currency.trim().toLowerCase() ?? asset.symbol.toLowerCase()
    for (const tax of meta.tax?.purchase ?? [])
      out.push({ ...base, kind: tax.kind, label: tax.label, amount: Number(tax.amount), currency })
    if (meta.tax?.payment)
      out.push({ ...base, kind: 'payment', label: '', amount: Number(amount), currency: asset.symbol.toLowerCase() })
  }
  return out
}

const round = (value: number) => String(+value.toFixed(8))

export function takeTaxesPaid(from: string, to: string, currency: string): TaxesPaidReport {
  const target = currency.toLowerCase()
  const rows = new Map<string, { row: TaxPaidRow; operations: Set<string> }>()
  const months = new Map<string, number>()
  const missing = new Set<string>()
  let total = 0
  for (const line of lines()) {
    if (line.day < from || line.day > to) continue
    const rate = priceOf(line.currency) / (priceOf(target) || NaN)
    if (!Number.isFinite(rate) || rate <= 0) {
      missing.add(line.currency)
      continue
    }
    const value = line.amount * rate
    const inTotal = true
    const key = `${line.kind}\u0000${line.label.trim().toLowerCase()}`
    const entry = rows.get(key) ?? {
      row: { kind: line.kind, label: line.label.trim(), amount: '0', operations: 0, in_total: inTotal },
      operations: new Set<string>(),
    }
    entry.row.amount = round(Number(entry.row.amount) + value)
    entry.operations.add(line.operation)
    rows.set(key, entry)
    if (inTotal) {
      total += value
      months.set(line.day.slice(0, 7), (months.get(line.day.slice(0, 7)) ?? 0) + value)
    }
  }
  const list = [...rows.values()].map(({ row, operations }) => ({ ...row, operations: operations.size }))
  list.sort(
    (left, right) => Number(right.in_total) - Number(left.in_total) || Number(right.amount) - Number(left.amount),
  )
  return {
    currency: target,
    total: round(total),
    rows: list,
    by_month: [...months.entries()].sort().map(([month, amount]) => ({ month, amount: round(amount) })),
    missing_rates: [...missing].sort(),
  }
}

export const taxesPaidCommands: MockCommands = {
  get_taxes_paid: ({ args }) => {
    const from = String(args?.from ?? '')
    const to = String(args?.to ?? '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) refuse('a date must look like YYYY-MM-DD')
    if (from > to) refuse('the period ends before it starts')
    const currency = String(args?.currency ?? '').trim() || mockAppSettings.base_currency
    return resolve(takeTaxesPaid(from, to, currency))
  },
}
