/**
 * «Налоги» in the mock (redesign v3.5, ADR 07): `crates/usecases/src/usecases/taxes/board.rs` and
 * `crates/reports/src/taxes/usn_income.rs`. Only RUB operations count here; the core converts others at their rate.
 */

import { txMeta } from '@/shared/lib/transactions'

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockStores, mockTransactions } from '../demo'
import { mockTaxes, taxSettingsView } from './settings'

type Income = { date: string; amount: number }
type Paid = { kind: TaxPaymentKind; year: number; part?: number; amount: number }

const percentOf = (rate: string, base: number) => Math.round(base * Number(rate)) / 100
const positive = (value: number) => Math.max(0, value)
const dateIn = (date: TaxDate, year: number) =>
  `${date.next_year ? year + 1 : year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`

function advanceDate(year: number, quarter: number, day: number) {
  const month = quarter * 3
  const last = new Date(year, month + 1, 0).getDate()
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
}

export function usnIncomeBoard(year: number, values: TaxYear, incomes: Income[], payments: Paid[]): UsnIncomeBoard {
  const ofYear = incomes.filter((item) => item.date.startsWith(String(year)))
  const income = ofYear.reduce((sum, item) => sum + item.amount, 0)
  const extra = percentOf(values.extra_rate, positive(income - Number(values.extra_threshold)))
  const fixedCut = values.reduce_by_contributions ? Number(values.fixed_contributions) : 0
  const extraCut = values.extra_reduces_same_year ? extra : 0
  const paid = (wanted: (payment: Paid) => boolean) =>
    payments
      .filter((payment) => payment.year === year && wanted(payment))
      .reduce((sum, payment) => sum + payment.amount, 0)
  const periods: UsnPeriod[] = []
  let cumulative = 0
  let dueBefore = 0
  for (let quarter = 1; quarter <= 4; quarter += 1) {
    const quarterIncome = ofYear
      .filter((item) => Math.floor((Number(item.date.slice(5, 7)) - 1) / 3) + 1 === quarter)
      .reduce((sum, item) => sum + item.amount, 0)
    cumulative += quarterIncome
    const tax = percentOf(values.usn_income_rate, cumulative)
    const reduction = Math.min(quarter === 4 ? fixedCut + extraCut : fixedCut, tax)
    const due = positive(tax - reduction - dueBefore)
    dueBefore += due
    const last = quarter === 4
    periods.push({
      quarter,
      income: String(quarterIncome),
      cumulative: String(cumulative),
      tax: String(tax),
      reduction: String(reduction),
      due: String(due),
      due_date: last ? dateIn(values.tax_due, year) : advanceDate(year, quarter, values.advance_day),
      paid: String(
        paid((payment) =>
          last ? payment.kind === 'usn_year' : payment.kind === 'usn_advance' && payment.part === quarter,
        ),
      ),
    })
  }
  const tax = percentOf(values.usn_income_rate, income)
  const reduction = Math.min(fixedCut + extraCut, tax)
  const payable = positive(tax - reduction)
  const advances = paid((payment) => payment.kind === 'usn_advance')
  const yearPaid = paid((payment) => payment.kind === 'usn_year')
  const fixedPaid = paid((payment) => payment.kind === 'contributions_fixed')
  const extraPaid = paid((payment) => payment.kind === 'contributions_extra')
  return {
    year,
    rate: values.usn_income_rate,
    income: String(income),
    periods,
    tax: String(tax),
    reduction: String(reduction),
    payable: String(payable),
    advances_paid: String(advances),
    left: String(positive(payable - advances - yearPaid)),
    fixed_contributions: values.fixed_contributions,
    fixed_due: dateIn(values.fixed_due, year),
    fixed_paid: String(fixedPaid),
    extra_contribution: String(extra),
    extra_due: dateIn(values.extra_due, year),
    extra_paid: String(extraPaid),
    total: String(payable + Number(values.fixed_contributions) + extra),
    paid_total: String(advances + yearPaid + fixedPaid + extraPaid),
  }
}

function activity(year: number) {
  const incomes: Income[] = []
  const unsorted = { count: 0, amount: 0 }
  for (const tx of mockTransactions) {
    if (!('topup' in tx) || tx.topup.asset.symbol.toUpperCase() !== 'RUB') continue
    const meta = txMeta(tx)
    if (!meta.timestamp.startsWith(String(year))) continue
    const account = mockStores.some((store) => store.id === tx.topup.store_id && store.business)
    if (!(meta.tax?.business ?? account)) continue
    const kind = meta.tax?.income_kind
    if (kind && kind !== 'activity') continue
    const amount = Number(tx.topup.amount)
    if (!kind) {
      unsorted.count += 1
      unsorted.amount += amount
    }
    incomes.push({ date: meta.timestamp.slice(0, 10), amount })
  }
  return { incomes, unsorted: { count: unsorted.count, amount: String(unsorted.amount) } }
}

function payments(): Paid[] {
  return mockTransactions.flatMap((tx) => {
    if (!('payment' in tx) || tx.payment.asset.symbol.toUpperCase() !== 'RUB') return []
    const tag = txMeta(tx).tax?.payment
    return tag ? [{ kind: tag.kind, year: tag.year, part: tag.part, amount: Number(tx.payment.amount) }] : []
  })
}

export const taxBoardCommands: MockCommands = {
  get_tax_board: ({ args }) => {
    const year = Number(args?.year ?? new Date().getFullYear())
    const settings = mockTaxes.settings
    const view = taxSettingsView(settings, year)
    const { incomes, unsorted } = activity(year)
    return resolve({
      year,
      regime: settings.regime,
      example: view.example,
      as_of: new Date().toISOString().slice(0, 10),
      currency: 'rub',
      ...(settings.regime === 'usn_income'
        ? { usn_income: usnIncomeBoard(year, view.values, incomes, payments()) }
        : {}),
      unsorted,
    } satisfies TaxBoardView)
  },
}
