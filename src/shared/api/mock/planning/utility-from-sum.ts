/** A meter reading from the paid sum for `pnpm dev`: the solver, the month's meter, the formula of one month and the
 * backfill, like `from_sum*.rs` and `month_meter.rs`. The formula is evaluated by the mock formula (`previewFormula`). */

import { itemAt } from '@/shared/lib/utility-rates'
import { fail, iso, now, readings, uuid, utilities } from './state'
import { paymentsOf } from './utility-calc'
import { previewFormula } from './utility-formula'

const CAP = 10_000_000
const PRECISION = 0.001

const round = (value: number, places: number) => {
  const scale = 10 ** places
  return Math.round(value * scale) / scale
}
const daysIn = (period: string) =>
  new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate()

export function meterOf(item: UtilityItem, period: string) {
  const priced = itemAt(item, period)
  return 'metered' in priced.kind ? priced.kind.metered : fail(`utility ${item.id} is not a meter`, 'INVALID_INPUT')
}

/** The readings the sheet sees: a typed one hides a derived one of its month. */
export function visible(itemId: string): MeterReading[] {
  const own = readings.filter((entry) => entry.item_id === itemId && (entry.zone ?? null) === null)
  const typed = new Set(own.filter((entry) => (entry.source ?? 'typed') === 'typed').map((entry) => entry.period))
  return own
    .filter((entry) => (entry.source ?? 'typed') === 'typed' || !typed.has(entry.period))
    .sort((left, right) => left.period.localeCompare(right.period) || (left.day ?? 99) - (right.day ?? 99))
}

const before = (itemId: string, period: string) =>
  visible(itemId)
    .filter((entry) => entry.period < period)
    .at(-1)

function priceAt(item: UtilityItem, period: string, previous: number, used: number, text: string | null) {
  const meter = meterOf(item, period)
  const preview = previewFormula({
    tariff: meter.tariff,
    formula: text ?? meter.formula,
    zones: [],
    readings: [{ zone: null, previous: String(previous), current: String(previous + used) }],
    days: daysIn(period),
  })
  return preview.issue ? preview.issue : Number(preview.amount)
}

/** `consumption_for_sum`: tariff only is exact, a formula is solved by bisection. */
export function consumptionForSum(
  item: UtilityItem,
  period: string,
  previous: number,
  amount: number,
  override: string | null,
): number | FromSumIssue {
  const meter = meterOf(item, period)
  if (meter.zones.length) return { kind: 'zones' }
  const text = [override, meter.formula].map((entry) => entry?.trim()).find((entry) => entry) ?? null
  if (!text) return Number(meter.tariff) > 0 ? round(amount / Number(meter.tariff), 2) : { kind: 'not_increasing' }
  const price = (used: number) => priceAt(item, period, previous, used, text)
  const atZero = price(0)
  if (typeof atZero !== 'number') return { kind: 'formula', issue: atZero }
  if (atZero > amount) return { kind: 'above_at_zero' }
  if (atZero === amount) return 0
  let low = 0
  let high = 1
  let last = atZero
  for (;;) {
    const value = price(high)
    if (typeof value !== 'number') return { kind: 'formula', issue: value }
    if (value < last) return { kind: 'not_increasing' }
    if (value >= amount) break
    if (high >= CAP) return { kind: value <= atZero ? 'not_increasing' : 'unreachable' }
    last = value
    low = high
    high *= 2
  }
  while (high - low > PRECISION) {
    const middle = (low + high) / 2
    const value = price(middle)
    if (typeof value !== 'number') return { kind: 'formula', issue: value }
    if (value < amount) low = middle
    else high = middle
  }
  return round(high, 2)
}

export const isIssue = (value: number | FromSumIssue): value is FromSumIssue => typeof value !== 'number'

export function paidOf(item: UtilityItem, period: string) {
  const payments = (paymentsOf(item).get(period) ?? []).filter((tx) => 'payment' in tx)
  const paid = payments.reduce((sum, tx) => sum + ('payment' in tx ? Number(tx.payment.amount) : 0), 0)
  const operation =
    payments
      .map((tx) => ('payment' in tx ? tx.payment.meta.utility_formula?.trim() : undefined))
      .find((text) => text) ?? null
  return { paid, operation, ids: payments.map((tx) => ('payment' in tx ? tx.payment.meta.id : '')) }
}

function push(item: UtilityItem, period: string, value: number, day: number | null): MeterReading {
  const known = readings.findIndex(
    (entry) => entry.item_id === item.id && entry.period === period && entry.zone === null && entry.day === day,
  )
  if (known >= 0) readings.splice(known, 1)
  const reading: MeterReading = {
    id: uuid(),
    item_id: item.id,
    value: String(value),
    period,
    recorded_at: iso(now()),
    day,
    zone: null,
    source: 'from_sum',
  }
  readings.push(reading)
  return reading
}

/** A one-zone meter's reading from a paid sum, written like `pay_utility_bill` does. */
export function deriveOnPay(line: PayUtilityLine, item: UtilityItem, period: string) {
  const typedHere = visible(item.id).some((entry) => entry.period === period && (entry.source ?? 'typed') === 'typed')
  if (line.reading || line.zone_readings.length || line.move_split || typedHere) return
  const previous = before(item.id, period)
  if (!previous || !(Number(line.amount) > 0)) return
  const used = consumptionForSum(item, period, Number(previous.value), Number(line.amount), line.formula ?? null)
  if (!isIssue(used)) push(item, period, round(Number(previous.value) + used, 2), line.reading_day ?? null)
}

/** The month's derived reading and the later chain on it, counted again; stops at a typed reading. */
export function rederiveFrom(item: UtilityItem, period: string, formulaNow?: string | null) {
  // As the core: a month read by hand is not counted from its sum, and nothing after it moves.
  if (visible(item.id).some((entry) => entry.period === period && (entry.source ?? 'typed') === 'typed')) return
  const stop = visible(item.id).find((entry) => entry.period > period && (entry.source ?? 'typed') === 'typed')?.period
  const chain = [
    ...new Set([
      period,
      ...visible(item.id)
        .filter((entry) => entry.source === 'from_sum' && entry.period > period && (!stop || entry.period < stop))
        .map((entry) => entry.period),
    ]),
  ].sort()
  for (const month of chain) {
    const { paid, operation } = paidOf(item, month)
    if (!(paid > 0)) {
      if (month === period) fail(`nothing paid in ${month}`, 'INVALID_INPUT')
      break
    }
    const previous = before(item.id, month) ?? fail(`${month}: no earlier reading to count from`, 'INVALID_INPUT')
    const text = month === period && formulaNow !== undefined ? formulaNow : operation
    const used = consumptionForSum(item, month, Number(previous.value), paid, text)
    const counted = isIssue(used) ? fail(`${month}: ${used.kind}`, 'INVALID_INPUT') : used
    const day =
      readings.find((entry) => entry.item_id === item.id && entry.period === month && entry.source === 'from_sum')
        ?.day ?? null
    push(item, month, round(Number(previous.value) + counted, 2), day)
  }
}

/** After a typed reading: the derived one of its month goes, the chain after it is counted again. */
export function afterTypedReading(reading: MeterReading) {
  const item = utilities.find((entry) => entry.id === reading.item_id)
  if (!item || (reading.source ?? 'typed') !== 'typed' || reading.zone) return
  for (let index = readings.length - 1; index >= 0; index -= 1) {
    const other = readings[index]
    if (other.item_id === item.id && other.period === reading.period && other.source === 'from_sum')
      readings.splice(index, 1)
  }
  const stop = visible(item.id).find((entry) => entry.period > reading.period && (entry.source ?? 'typed') === 'typed')
  const first = visible(item.id).find(
    (entry) => entry.source === 'from_sum' && entry.period > reading.period && (!stop || entry.period < stop.period),
  )
  if (!first) return
  try {
    rederiveFrom(item, first.period)
  } catch {
    // best effort, like the core
  }
}

function monthMeter(itemId: string, period: string): UtilityMonthMeter {
  const item = utilities.find((entry) => entry.id === itemId) ?? fail('not found', 'MISSING')
  const meter = meterOf(item, period)
  const { paid, operation, ids } = paidOf(item, period)
  const text = operation ?? (meter.formula?.trim() || null)
  const multiZone = meter.zones.length > 0
  const own = visible(item.id).filter((entry) => entry.period === period)
  const end = own.at(-1)
  const base = end ? (before(item.id, period) ?? (own.length > 1 ? own[0] : undefined)) : undefined
  const fromSum = end?.source === 'from_sum' || base?.source === 'from_sum'
  const previous = base ? Number(base.value) : null
  const consumption = end && previous !== null ? Number(end.value) - previous : null
  let formulaAmount: number | null = null
  if (end && previous !== null && !fromSum) {
    const billed = priceAt(item, period, previous, Number(end.value) - previous, text)
    formulaAmount = typeof billed === 'number' ? billed : null
  }
  const diff = formulaAmount === null ? 0 : paid - formulaAmount
  const mismatch =
    formulaAmount !== null && paid > 0 && formulaAmount > 0 && Math.abs(diff) > 0.01
      ? { amount: diff.toFixed(2), pct: String(round((diff / formulaAmount) * 100, 1)) }
      : null
  let issue: FromSumIssue | null = null
  if (paid > 0 && !end && !multiZone) {
    const prior = before(item.id, period)
    if (!prior) issue = { kind: 'no_previous' }
    else {
      const used = consumptionForSum(item, period, Number(prior.value), paid, operation)
      if (isIssue(used)) issue = used
    }
  }
  return {
    item_id: item.id,
    period,
    unit: meter.unit,
    tariff: meter.tariff,
    multi_zone: multiZone,
    previous: previous === null ? null : String(previous),
    reading: end ? end.value : null,
    consumption: consumption === null ? null : String(round(consumption, 4)),
    ...(end ? { source: end.source ?? 'typed' } : {}),
    formula_text: text,
    operation_formula: operation,
    paid: paid.toFixed(2),
    tx_ids: ids,
    formula_amount: formulaAmount === null ? null : formulaAmount.toFixed(2),
    mismatch,
    from_sum_issue: issue,
  }
}

function setMonthFormula(itemId: string, period: string, formula: string | null) {
  const item = utilities.find((entry) => entry.id === itemId) ?? fail('not found', 'MISSING')
  const text = formula?.trim() || null
  const { ids } = paidOf(item, period)
  if (!ids.length)
    fail(`nothing is paid for ${itemId} in ${period}: send the formula with the payment`, 'INVALID_INPUT')
  if (text) {
    const checked = previewFormula({
      tariff: '1',
      formula: text,
      zones: [],
      readings: [{ zone: null, previous: '0', current: '1' }],
      days: 30,
    })
    if (checked.issue) fail(checked.issue.text_en, 'INVALID_INPUT')
  }
  rederiveFrom(item, period, text)
  for (const tx of paymentsOf(item).get(period) ?? [])
    if ('payment' in tx) tx.payment.meta.utility_formula = text ?? undefined
  return monthMeter(itemId, period)
}

/** The commands of the derived readings; `undefined` when `cmd` is not one. */
export function planFromSum(cmd: string, args: Record<string, unknown> | undefined): unknown {
  const itemId = String(args?.itemId ?? '')
  const period = String(args?.period ?? '')
  switch (cmd) {
    case 'utility_month_meter':
      return monthMeter(itemId, period)
    case 'utility_tx_meter': {
      const id = String(args?.txId ?? '')
      for (const item of utilities) {
        if (!('metered' in item.kind)) continue
        for (const [month, txs] of paymentsOf(item))
          if (txs.some((tx) => 'payment' in tx && tx.payment.meta.id === id)) return monthMeter(item.id, month)
      }
      return null
    }
    case 'preview_utility_from_sum': {
      const item = utilities.find((entry) => entry.id === itemId) ?? fail('not found', 'MISSING')
      const previous = before(item.id, period)
      const empty = { previous: null, consumption: null, reading: null }
      if (!previous) return { ...empty, issue: { kind: 'no_previous' } }
      const used = consumptionForSum(
        item,
        period,
        Number(previous.value),
        Number(args?.amount),
        (args?.formula as string | null) ?? null,
      )
      if (isIssue(used)) return { ...empty, issue: used }
      return {
        previous: previous.value,
        consumption: String(used),
        reading: String(round(Number(previous.value) + used, 2)),
        issue: null,
      }
    }
    case 'set_utility_month_formula':
      return setMonthFormula(itemId, period, (args?.formula as string | null) ?? null)
    default:
      return undefined
  }
}
