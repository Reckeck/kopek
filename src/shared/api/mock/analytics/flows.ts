/** Analytics mock context, months of a filter and money flows. */

import { txLegs, txMeta } from '@/shared/lib/transactions'
import { countedKeys, rootKeys } from '../category-count'
import { monthShares } from '../period'
import type { CardSpending } from '../card-spending'
import type { MockBasis } from '../period'

export interface AnalyticsMockContext {
  transactions: Transaction[]
  /** The card purchases of the crypto module: spending counts them, nothing else does (card-fx D13). */
  purchases?: readonly CardSpending[]
  categories: Category[]
  stores: Store[]
  priceOf: (symbol: string) => number
  currency: string
  /** The factor from the flows' USD into `currency` when a report asks for its own currency (`inReportTerms`). */
  scale?: number
  /** The wallets a report covers (`inReportTerms`); none = every wallet. */
  scope?: ReadonlySet<string>
}

export const money = (value: number) => String(Math.round(value * 100) / 100)
/** The local day of a moment, as the operations list filters by day (the core's calendar is local too). */
export const localDay = (iso: string) => {
  const date = new Date(iso)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

export function monthsOf(filter: ReportFilter, kind: ReportKind): string[] {
  const now = new Date()
  if (kind === 'year') {
    const year = filter.year ?? now.getFullYear()
    return Array.from({ length: 12 }, (_unused, index) => `${year}-${String(index + 1).padStart(2, '0')}`)
  }
  const to = filter.to ? new Date(`${filter.to}-01T12:00`) : new Date(now.getFullYear(), now.getMonth(), 1, 12)
  const from = filter.from ? new Date(`${filter.from}-01T12:00`) : new Date(to.getFullYear(), to.getMonth() - 11, 1, 12)
  const out: string[] = []
  for (const cursor = new Date(from); cursor <= to && out.length < 120; cursor.setMonth(cursor.getMonth() + 1)) {
    out.push(monthKey(cursor))
  }
  return out
}

export interface MockFlow {
  month: string
  date: string
  group: CategoryGroup | null
  /** The first category: what a label that shows one category reads. */
  key: string
  /** The categories it carries. */
  carried: string[]
  /** Every category it counts in: the carried ones and their parents (spec «Subcategories»). */
  counted: string[]
  /** The top-level categories of the carried ones, each once; `['']` without a category. */
  roots: string[]
  value: number
  /** The tax withheld from an income, valued like `value` (which is the net after it); 0 otherwise. */
  withheld: number
  incoming: boolean
  /** Read by period and the operation has a period or a spread: it also counts in a window its month overlaps. */
  periodic?: boolean
  txId: string
  /** The wallet the principal leg moved in. */
  storeId?: string
  /** What the principal leg moved, in its own currency (upper case), unsigned. */
  native?: { currency: string; amount: number }
  /** The currency (upper case) the rates do not know: the flow counts as zero. */
  unpriced: string | null
}

/**
 * Whether a flow belongs to the days `from..to` (`YYYY-MM-DD`), like `in_window` of `planning/flows.rs`: paid inside and
 * counted in the month it was paid; a flow read by period also when the month it counts in overlaps the window.
 */
export function flowInWindow(flow: MockFlow, from: string, to: string): boolean {
  const paidInside = flow.date >= from && flow.date <= to && flow.month === flow.date.slice(0, 7)
  if (!flow.periodic) return paidInside
  return paidInside || (flow.month >= from.slice(0, 7) && flow.month <= to.slice(0, 7))
}

/** The flows read by `basis`: by the period an operation is for (default), or by the day the money moved. */
export function flows(ctx: AnalyticsMockContext, basis: MockBasis = 'period'): MockFlow[] {
  const bought = (ctx.purchases ?? []).map(({ tx, refund }) => ({ tx, sign: refund ? -1 : 1 }))
  return [...ctx.transactions.map((tx) => ({ tx, sign: 1 })), ...bought].flatMap(({ tx, sign }, at) => {
    const meta = txMeta(tx)
    const key = meta.categories[0] ?? ''
    const carried = [...meta.categories]
    const counted = countedKeys(carried, ctx.categories)
    const roots = rootKeys(carried, ctx.categories)
    const group = ctx.categories.find((entry) => entry.key === key)?.group ?? null
    if (!('topup' in tx) && !('payment' in tx)) return []
    const leg = txLegs(tx).find((entry) => entry.role === 'principal')
    if (!leg) return []
    const price = Number(leg.price_usd) || ctx.priceOf(leg.asset.symbol)
    if (ctx.scope && !ctx.scope.has(leg.store_id)) return []
    // A purchase counts with its fee: the whole of what the card took.
    const fee = at >= ctx.transactions.length && 'payment' in tx ? Number(tx.payment.fee?.amount ?? 0) : 0
    const value = sign * (Math.abs(Number(leg.amount)) + fee) * price * (ctx.scale ?? 1)
    const withheldShare =
      'topup' in tx && Number(leg.amount) ? Number(meta.tax?.withheld?.amount ?? 0) / Number(leg.amount) : 0
    // The money month is the local one, like the days and `monthsOf` (the core reads the vault's calendar zone).
    return monthShares(meta.period, meta.spread, localDay(meta.timestamp).slice(0, 7), value, basis).map((share) => ({
      month: share.month,
      date: localDay(meta.timestamp),
      group,
      key,
      carried,
      counted,
      roots,
      value: share.value,
      withheld: share.value * withheldShare,
      incoming: 'topup' in tx,
      periodic: basis === 'period' && Boolean(meta.period || meta.spread),
      txId: meta.id,
      storeId: leg.store_id,
      native: { currency: leg.asset.symbol.toUpperCase(), amount: share.value / (price * (ctx.scale ?? 1) || 1) },
      unpriced: price ? null : leg.asset.symbol.toUpperCase(),
    }))
  })
}

/**
 * The context a cash-flow or categories report is built in, as the backend reads its filter: amounts in
 * `filter.currency` when one is asked (the flows are in USD), only the wallets of `filter.scope` (with their
 * sub-wallets when `include_children`).
 */
export function inReportTerms(ctx: AnalyticsMockContext, filter: ReportFilter): AnalyticsMockContext {
  let out = ctx
  const asked = filter.currency?.toLowerCase()
  const rate = asked ? ctx.priceOf(asked.toUpperCase()) : 0
  if (asked && rate && asked !== ctx.currency.toLowerCase()) out = { ...out, currency: asked, scale: 1 / rate }
  const ids = filter.scope?.store_ids ?? []
  if (ids.length) {
    const covered = new Set(ids)
    for (let grew = filter.scope.include_children; grew; ) {
      grew = false
      for (const store of ctx.stores) {
        if (store.parent_id && covered.has(store.parent_id) && !covered.has(store.id)) {
          covered.add(store.id)
          grew = true
        }
      }
    }
    out = { ...out, scope: covered }
  }
  return out
}

export function meta(ctx: AnalyticsMockContext, months: string[], filter: ReportFilter): ReportMeta {
  return { currency: ctx.currency, months, real_terms: filter.real_terms, inflation_rate: null, insights: [] }
}
