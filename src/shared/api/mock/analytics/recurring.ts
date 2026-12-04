/** Payments that repeat by themselves but that no automation makes, over the mock ledger (`planning/recurring_detect.rs`). */

import { txMeta } from '@/shared/lib/transactions'
import { flows } from './flows'
import type { AnalyticsMockContext } from './flows'

const MIN_MONTHS = 3
const AMOUNT_TOLERANCE = 0.1
const DAY_TOLERANCE = 5
const MAX_PER_MONTH = 2

export interface RecurringPayment {
  payeeKey: string
  payee: string
  category: string | null
  amount: number
  day: number
  months: number
}

interface Occurrence {
  slot: number
  day: number
  amount: number
}

/** What an automation pays: the note and the first category of its payment template, valued in USD. */
interface AutomatedPayment {
  key: string
  category: string | null
  amount: number
}

const payeeOf = (tx: Transaction): { key: string; label: string } | null => {
  const label = txMeta(tx).comment.trim()
  return label ? { key: `comment:${label.toLowerCase()}`, label } : null
}

const isAutomated = (tx: Transaction) => {
  const origin = txMeta(tx).origin
  return typeof origin === 'object' && ('workflow' in origin || 'automation' in origin)
}

const within = (reference: number, other: number) => Math.abs(other - reference) <= reference * AMOUNT_TOLERANCE

function runLike(anchor: Occurrence, occurrences: Occurrence[], slots: number): Occurrence[] {
  const run: Occurrence[] = []
  for (let slot = slots - 1; slot >= 0; slot--) {
    const inMonth = occurrences.filter((entry) => entry.slot === slot)
    if (inMonth.length > MAX_PER_MONTH) break
    const like = inMonth.find(
      (entry) => within(anchor.amount, entry.amount) && Math.abs(entry.day - anchor.day) <= DAY_TOLERANCE,
    )
    if (!like) break
    run.push(like)
  }
  return run
}

const median = (values: number[]) => [...values].sort((left, right) => left - right)[Math.floor(values.length / 2)]

/** The repeating payments of `window` (`YYYY-MM`, oldest first) that no automation covers, biggest first. */
export function unautomatedRecurring(
  ctx: AnalyticsMockContext,
  window: string[],
  automated: AutomatedPayment[],
): RecurringPayment[] {
  const byId = new Map(ctx.transactions.map((tx) => [txMeta(tx).id, tx]))
  const groups = new Map<string, { label: string; category: string | null; payeeKey: string; list: Occurrence[] }>()
  for (const flow of flows(ctx, 'period')) {
    const slot = window.indexOf(flow.month)
    const tx = byId.get(flow.txId)
    if (slot < 0 || !tx || flow.incoming || flow.unpriced || flow.group === null || isAutomated(tx)) continue
    const payee = payeeOf(tx)
    if (!payee) continue
    const category = flow.key || null
    const id = `${payee.key}|${category ?? ''}`
    const group = groups.get(id) ?? { label: payee.label, category, payeeKey: payee.key, list: [] }
    group.list.push({ slot, day: Number(flow.date.slice(8, 10)), amount: flow.value })
    groups.set(id, group)
  }
  const found: RecurringPayment[] = []
  for (const group of groups.values()) {
    const runs = group.list.map((anchor) => runLike(anchor, group.list, window.length))
    const best = runs.reduce((top, run) => (run.length > top.length ? run : top), [])
    if (best.length < MIN_MONTHS) continue
    const amount = median(best.map((entry) => entry.amount))
    const covered = automated.some(
      (item) => item.key === group.payeeKey || (item.category === group.category && within(amount, item.amount)),
    )
    if (covered) continue
    found.push({
      payeeKey: group.payeeKey,
      payee: group.label,
      category: group.category,
      amount,
      day: median(best.map((entry) => entry.day)),
      months: best.length,
    })
  }
  return found.sort((left, right) => right.amount - left.amount)
}

/** The payments of the active automations, as the detector compares them. */
export function automatedPayments(automations: Automation[], priceOf: (symbol: string) => number): AutomatedPayment[] {
  return automations
    .filter((automation) => automation.active && 'payment' in automation.template)
    .map((automation) => {
      const payment = (automation.template as { payment: PaymentTx }).payment
      return {
        key: payeeOf({ payment } as Transaction)?.key ?? '',
        category: payment.meta.categories[0] ?? null,
        amount: Math.abs(Number(payment.amount)) * priceOf(payment.asset.symbol),
      }
    })
}
