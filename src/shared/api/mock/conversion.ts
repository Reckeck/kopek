/** Paying in another currency in the mock (card-fx D4, D5, D8): the cost of a payment, the conversion report and the
 * account setting. Mirrors `crates/money/src/payment_cost.rs`, `crates/reports/src/conversion.rs` and
 * `crates/usecases/src/usecases/money/conversion.rs`. The mock has one rate per currency, so everything is valued at
 * today's rate where the core uses the rate of the operation's moment. */

import { txId, txMeta } from '@/shared/lib/transactions'

import { resolve } from './core'
import { localDay } from './analytics/flows'
import type { MockCommands } from './core'
import { mockStores, mockTransactions } from './demo'
import { costOf, costView, measuredOf, rateOf, text } from './conversion-cost'
import type { Cost } from './conversion-cost'
import { fail } from './planning/state'
import { mockAppSettings } from './vault-data'
import { cardPaymentsOf } from './card-payments'

const PAYING_KINDS: readonly StoreKind[] = ['bank', 'exchange', 'crypto']

const isDay = (raw: string) => /^\d{4}-\d{2}-\d{2}$/.test(raw)

const statusOf = (cost: Cost): ConversionStatus =>
  cost.estimated ? 'estimated' : measuredOf(cost) ? 'measured' : 'no_rate'

function subtree(rootId: string): Set<string> {
  const ids = new Set([rootId])
  for (let grew = true; grew; ) {
    grew = false
    for (const store of mockStores)
      if (store.parent_id && ids.has(store.parent_id) && !ids.has(store.id)) {
        ids.add(store.id)
        grew = true
      }
  }
  return ids
}

interface BaseSum {
  measured: number
  estimated: number
  no_rate: number
  unconverted: number
  loss: number
  cashback: number
  net_loss: number
  cashback_apart: number
  cashback_unrated: number
}
const emptySum = (): BaseSum => ({
  measured: 0,
  estimated: 0,
  no_rate: 0,
  unconverted: 0,
  loss: 0,
  cashback: 0,
  net_loss: 0,
  cashback_apart: 0,
  cashback_unrated: 0,
})

export function takeConversionReport(input: ConversionReportInput): ConversionReport {
  if (!isDay(input.from) || !isDay(input.to)) fail('a date must look like YYYY-MM-DD')
  if (input.from > input.to) fail('the period ends before it starts')
  if (input.store_id && !mockStores.some((store) => store.id === input.store_id))
    fail(`store ${input.store_id}`, 'MISSING')
  const scope = input.store_id ? subtree(input.store_id) : null
  const base = mockAppSettings.base_currency.toLowerCase()
  const operations: ConversionOperation[] = []
  const currencies = new Map<string, ConversionCurrency>()
  const accounts = new Map<string, BaseSum>()
  const total = emptySum()
  for (const tx of [...mockTransactions, ...cardPaymentsOf()]) {
    const day = localDay(txMeta(tx).timestamp)
    if (!('payment' in tx) || day < input.from || day > input.to) continue
    if (scope && !scope.has(tx.payment.store_id)) continue
    const cost = costOf(tx)
    if (!cost) continue
    const status = statusOf(cost)
    const toBase = rateOf(cost.priceCurrency, base)
    const figures = status === 'measured' ? measuredOf(cost) : null
    const apart = status === 'estimated' && cost.market !== null ? cost.back * cost.market : null
    const unvaluedApart = status !== 'measured' && cost.back > 0 && (status === 'no_rate' || apart === null)
    const unrated = cost.unrated + Number(unvaluedApart)
    const row: ConversionOperation = {
      tx_id: cost.txId,
      store_id: cost.storeId,
      timestamp: cost.timestamp,
      price: text(cost.price),
      price_currency: cost.priceCurrency,
      paid_asset: cost.paidAsset,
      charged: text(cost.charged),
      status,
      cashback_unrated: unrated,
      ...(apart === null ? {} : { cashback_apart: text(apart) }),
      ...(figures
        ? {
            loss: text(figures.loss),
            loss_percent: text(figures.percent),
            cashback: text(figures.cashback),
            net_loss: text(figures.netLoss),
            ...(toBase === null ? {} : { loss_base: text(figures.loss * toBase) }),
          }
        : {}),
    }
    operations.push(row)
    const sum = currencies.get(cost.priceCurrency) ?? {
      currency: cost.priceCurrency,
      operations: 0,
      spent: '0',
      measured_spent: '0',
      charged: '0',
      loss: '0',
      cashback: '0',
      net_loss: '0',
      cashback_apart: '0',
      cashback_unrated: 0,
      estimated: 0,
      no_rate: 0,
    }
    sum.operations += 1
    sum.spent = text(Number(sum.spent) + cost.price)
    sum.cashback_unrated += unrated
    const account = accounts.get(cost.storeId) ?? emptySum()
    for (const target of [total, account]) {
      target[status] += 1
      target.cashback_unrated += unrated
    }
    if (status === 'estimated') {
      sum.estimated += 1
      if (apart !== null) {
        sum.cashback_apart = text(Number(sum.cashback_apart) + apart)
        for (const target of [total, account]) {
          if (toBase === null) target.cashback_unrated += 1
          else target.cashback_apart += apart * toBase
        }
      }
    } else if (status === 'no_rate') sum.no_rate += 1
    else if (figures) {
      sum.measured_spent = text(Number(sum.measured_spent) + cost.price)
      sum.loss = text(Number(sum.loss) + figures.loss)
      sum.cashback = text(Number(sum.cashback) + figures.cashback)
      sum.net_loss = text(Number(sum.net_loss) + figures.netLoss)
      for (const target of [total, account]) {
        if (toBase === null) target.unconverted += 1
        else {
          target.loss += figures.loss * toBase
          target.cashback += figures.cashback * toBase
          target.net_loss += figures.netLoss * toBase
        }
      }
    }
    currencies.set(cost.priceCurrency, sum)
    accounts.set(cost.storeId, account)
  }
  operations.sort(
    (left, right) =>
      Number(left.status !== 'measured') - Number(right.status !== 'measured') ||
      Number(right.loss_base ?? Number.NEGATIVE_INFINITY) - Number(left.loss_base ?? Number.NEGATIVE_INFINITY) ||
      right.timestamp.localeCompare(left.timestamp),
  )
  const asBase = (sum: BaseSum) => ({
    measured: sum.measured,
    estimated: sum.estimated,
    no_rate: sum.no_rate,
    loss: text(sum.loss),
    cashback: text(sum.cashback),
    net_loss: text(sum.net_loss),
    cashback_apart: text(sum.cashback_apart),
    cashback_unrated: sum.cashback_unrated,
  })
  return {
    total: { currency: base, unconverted: total.unconverted, ...asBase(total) },
    currencies: [...currencies.values()]
      .sort((left, right) => left.currency.localeCompare(right.currency))
      .map((sum) => {
        const measured = Number(sum.measured_spent)
        return {
          ...sum,
          charged: text(measured + Number(sum.loss)),
          ...(measured > 0 ? { loss_percent: text((Number(sum.loss) / measured) * 100) } : {}),
        }
      }),
    by_account: [...accounts.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([store_id, sum]) => ({ store_id, ...asBase(sum) })),
    operations,
  }
}

/** V: the setting is for an account that can pay; the fee 0..100; a named currency not blank. */
function checkForeignSpend(store: Store, setting: ForeignSpend) {
  if (!PAYING_KINDS.includes(store.kind)) fail('paying in another currency is for a bank, an exchange or a wallet')
  if (setting.currency != null && !setting.currency.trim()) fail('choose the currency of the payment')
  if (setting.fee_percent != null && !(Number(setting.fee_percent) >= 0 && Number(setting.fee_percent) <= 100))
    fail('the conversion fee must be between 0 and 100')
}

export const conversionCommands: MockCommands = {
  get_conversion_report: ({ body }) => resolve(takeConversionReport(body as ConversionReportInput)),
  get_payment_cost: ({ args }) => {
    const id = String(args?.txId ?? '')
    const tx =
      [...mockTransactions, ...cardPaymentsOf()].find((entry) => txId(entry) === id) ??
      fail(`transaction ${id}`, 'MISSING')
    const cost = costOf(tx)
    return resolve(cost ? costView(cost) : null)
  },
  set_foreign_spend: ({ body }) => {
    const input = body as SetForeignSpendInput
    const store = mockStores.find((entry) => entry.id === input.store_id) ?? fail('store', 'MISSING')
    if (input.setting) {
      checkForeignSpend(store, input.setting)
      const currency = input.setting.currency?.trim().toLowerCase()
      store.foreign_spend = { ...input.setting, ...(currency ? { currency } : {}) }
    } else delete store.foreign_spend
    return resolve(store)
  },
}
