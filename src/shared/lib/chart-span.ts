import type { RouteLocationRaw } from 'vue-router'

import { formatDateRange } from '@/shared/lib/date-range'
import { hereBackQuery } from '@/shared/lib/drill'
import { formatMonthKey } from '@/shared/lib/format'
import { dayKey } from '@/shared/lib/period'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'

/**
 * A span picked on a time chart: dragged across it, or set as the chart's own period («Период…»). Both ends are
 * days, `YYYY-MM-DD`, inclusive. A chart by months reads a span as the months it touches.
 */
export interface ChartSpan {
  from: string
  to: string
}

/** How far a pointer moves before a press on a chart becomes a drag (a shorter move is a tap or a hover). */
export const SPAN_DRAG_PX = 8

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

function isDay(value: unknown): value is string {
  return typeof value === 'string' && ISO_DAY.test(value) && !Number.isNaN(new Date(`${value}T12:00:00`).getTime())
}

/** The span from both ends, in order; `null` unless both are days. */
export function spanOf(from: unknown, to: unknown): ChartSpan | null {
  if (!isDay(from) || !isDay(to)) return null
  return from <= to ? { from, to } : { from: to, to: from }
}

type QueryValue = string | null | (string | null)[] | undefined
const first = (value: QueryValue) => (Array.isArray(value) ? value[0] : value)

/** The span kept in the address: `?from=2026-03-12&to=2026-06-04`. */
export function spanFromQuery(query: Record<string, QueryValue>): ChartSpan | null {
  return spanOf(first(query.from), first(query.to))
}

/** The span as query keys; both gone without one. */
export function spanQuery(span: ChartSpan | null): { from: string | undefined; to: string | undefined } {
  return { from: span?.from, to: span?.to }
}

/** The last day of a `YYYY-MM` month. */
export function monthEndDay(month: string): string {
  const [year, number] = month.split('-').map(Number)
  const last = new Date(year, number, 0).getDate()
  return `${month}-${String(last).padStart(2, '0')}`
}

/**
 * The span of the chart's points `one`..`other` (either order). A key is a day (`YYYY-MM-DD`) or a month (`YYYY-MM`); a month
 * runs from its first day to its last, the running one only to `today`.
 */
export function spanOfKeys(keys: readonly string[], one: number, other: number, today = dayKey()): ChartSpan | null {
  const low = keys[Math.max(0, Math.min(one, other))]
  const high = keys[Math.min(keys.length - 1, Math.max(one, other))]
  if (!low || !high) return null
  if (low.length === 10) return spanOf(low, high)
  const end = monthEndDay(high.slice(0, 7))
  return spanOf(`${low.slice(0, 7)}-01`, end > today && today >= `${high.slice(0, 7)}-01` ? today : end)
}

/** The first and the last point of `keys` inside the span; `null` when none is. */
export function spanIndexes(keys: readonly string[], span: ChartSpan | null): { first: number; last: number } | null {
  if (!span) return null
  let low = -1
  let high = -1
  keys.forEach((key, index) => {
    const size = key.length
    if (key >= span.from.slice(0, size) && key <= span.to.slice(0, size)) {
      if (low < 0) low = index
      high = index
    }
  })
  return low < 0 ? null : { first: low, last: high }
}

/** The keys of the span (a chart's own period). */
export function keysInSpan<Item>(items: readonly Item[], keyOf: (item: Item) => string, span: ChartSpan): Item[] {
  return items.filter((item) => {
    const key = keyOf(item)
    return key >= span.from.slice(0, key.length) && key <= span.to.slice(0, key.length)
  })
}

/**
 * What the line did over the points `first`..`last`: the last value against the one just before the span (`base`
 * when the span starts at the first point: 0 for a running total, else the first value), and that as a percent.
 */
export function spanDelta(
  values: readonly number[],
  firstIndex: number,
  lastIndex: number,
  base?: number,
): { amount: number; pct: number | null } {
  const end = values[lastIndex] ?? 0
  const start = firstIndex > 0 ? (values[firstIndex - 1] ?? 0) : (base ?? values[firstIndex] ?? 0)
  const amount = end - start
  return { amount, pct: start === 0 ? null : (amount / Math.abs(start)) * 100 }
}

/** True when the span is whole months: from a 1st to a month's last day (or to `today` in the running month). */
export function isWholeMonths(span: ChartSpan, today = dayKey()): boolean {
  if (!span.from.endsWith('-01')) return false
  return span.to === monthEndDay(span.to.slice(0, 7)) || span.to === today
}

/** «мар – июн», «ноябрь», else the days: «12 мар – 4 июн», «3–12 ноя». */
export function formatChartSpan(span: ChartSpan, locale: string, today = dayKey()): string {
  if (!isWholeMonths(span, today)) return formatDateRange({ start: span.from, end: span.to }, locale)
  const from = span.from.slice(0, 7)
  const to = span.to.slice(0, 7)
  const ru = locale.startsWith('ru')
  const short = (month: string) =>
    ru
      ? formatMonthKey(month, { month: 'long' }, locale).slice(0, 3)
      : formatMonthKey(month, { month: 'short' }, locale).replace(/\.$/, '')
  if (from === to) return formatMonthKey(from, { month: 'long' }, locale).toLowerCase()
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${short(from)} ${from.slice(0, 4)} – ${short(to)} ${to.slice(0, 4)}`
  return `${short(from)} – ${short(to)}`
}

/** An edge of the shaded span on the chart: a month by its short name, a day as «12 мар». */
export function spanEdgeLabel(key: string, locale: string): string {
  if (key.length === 10) return formatDateRange({ start: key, end: null }, locale)
  return locale.startsWith('ru')
    ? formatMonthKey(key, { month: 'long' }, locale).slice(0, 3)
    : formatMonthKey(key, { month: 'short' }, locale).replace(/\.$/, '')
}

/** «Операции за период»: the Operations list over the span, narrowed to what the chart is about, with a chip back here. */
export function spanOperations(span: ChartSpan, subject: Partial<TxFilter> = {}): RouteLocationRaw {
  const query = txFilterToQuery(emptyTxFilter({ ...subject, from: span.from, to: span.to }))
  const set = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined))
  return { name: 'transactions', query: { ...set, ...hereBackQuery() } }
}

/** A chart's range: one of its presets (1М · 3М · 1Г · Всё) or a period of its own. */
export type ChartRange<Preset extends string> = Preset | ChartSpan

export function isPeriod<Preset extends string>(range: ChartRange<Preset>): range is ChartSpan {
  return typeof range === 'object'
}

/** `?range=quarter`, or a period as `?range=2026-03-12..2026-06-04`; anything else is the `fallback`. */
export function rangeFromQuery<Preset extends string>(
  value: QueryValue,
  presets: readonly Preset[],
  fallback: Preset,
): ChartRange<Preset> {
  const text = first(value) ?? ''
  if ((presets as readonly string[]).includes(text)) return text as Preset
  const [from, to] = text.split('..')
  return spanOf(from, to) ?? fallback
}

/** The range as its query value; the `fallback` leaves the address clean. */
export function rangeQuery<Preset extends string>(range: ChartRange<Preset>, fallback: Preset): string | undefined {
  if (isPeriod(range)) return `${range.from}..${range.to}`
  return range === fallback ? undefined : range
}
