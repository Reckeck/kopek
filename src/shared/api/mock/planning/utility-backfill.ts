/** `plan_utility_backfill` / `apply_utility_backfill` for `pnpm dev`, like `from_sum_backfill.rs`. */

import { fail, iso, now, readings, utilities, uuid } from './state'
import { paymentsOf } from './utility-calc'
import { consumptionForSum, isIssue, meterOf, paidOf, visible } from './utility-from-sum'

const round = (value: number, places: number) => {
  const scale = 10 ** places
  return Math.round(value * scale) / scale
}

const previousMonth = (period: string) => {
  const date = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)) - 2, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

/** `plan_utility_backfill`: forward from the nearest earlier reading, backward from the earliest one. */
function backfill(itemId: string, start: BackfillStart | null, write: boolean): BackfillPlan {
  const item = utilities.find((entry) => entry.id === itemId) ?? fail('not found', 'MISSING')
  if (meterOf(item, '9999-12').zones.length) fail('only a one-rate meter can be derived from sums', 'INVALID_INPUT')
  const paidPeriods = [...paymentsOf(item).keys()].filter((period) => paidOf(item, period).paid > 0).sort()
  const have = () => new Set(visible(item.id).map((entry) => entry.period))
  const candidates = paidPeriods.filter((period) => !have().has(period))
  const plan: BackfillPlan = { rows: [], needs_start: false }
  if (!candidates.length) return plan
  const staged: MeterReading[] = visible(item.id).map((entry) => ({ ...entry }))
  const created: { period: string; value: number; source: 'typed' | 'from_sum' }[] = []
  if (!staged.length) {
    if (!start) return { rows: [], needs_start: true }
    staged.push({
      id: 'start',
      item_id: item.id,
      value: start.value,
      period: start.period,
      recorded_at: '',
      day: null,
      zone: null,
    })
    created.push({ period: start.period, value: Number(start.value), source: 'typed' })
  }
  const earliest = [...staged].sort((left, right) => left.period.localeCompare(right.period))[0]
  const rows: BackfillRow[] = []
  const back: string[] = []
  const lastBefore = (period: string) =>
    [...staged]
      .filter((entry) => entry.period < period)
      .sort((left, right) => left.period.localeCompare(right.period))
      .at(-1)
  for (const period of candidates) {
    if (period <= earliest.period) {
      back.push(period)
      continue
    }
    const { paid, operation } = paidOf(item, period)
    const previous = lastBefore(period)
    const used = previous
      ? consumptionForSum(item, period, Number(previous.value), paid, operation)
      : ({ kind: 'no_previous' } as FromSumIssue)
    if (isIssue(used) || !previous) {
      rows.push({
        period,
        paid: paid.toFixed(2),
        consumption: null,
        reading: null,
        issue: isIssue(used) ? used : { kind: 'no_previous' },
      })
      continue
    }
    const value = round(Number(previous.value) + used, 2)
    staged.push({ id: period, item_id: item.id, value: String(value), period, recorded_at: '', day: null, zone: null })
    created.push({ period, value, source: 'from_sum' })
    rows.push({ period, paid: paid.toFixed(2), consumption: String(used), reading: String(value), issue: null })
  }
  const lowest = back.sort()[0]
  let next = earliest.period
  let nextReading = Number(earliest.value)
  let broken = false
  while (lowest) {
    const period = previousMonth(next)
    if (period < lowest) break
    const following = paidOf(item, next)
    let value: number | null = null
    let issue: FromSumIssue | null = { kind: 'no_previous' }
    if (!broken && following.paid > 0) {
      const rough = consumptionForSum(item, next, nextReading, following.paid, following.operation)
      const used = isIssue(rough)
        ? rough
        : consumptionForSum(item, next, nextReading - rough, following.paid, following.operation)
      if (isIssue(used)) issue = used
      else if (nextReading - used < 0) issue = { kind: 'reading', issue: 'the reading would go below zero' }
      else {
        value = round(nextReading - used, 2)
        issue = null
      }
    }
    if (value === null) broken = true
    if (back.includes(period)) {
      const { paid, operation } = paidOf(item, period)
      if (value === null) rows.push({ period, paid: paid.toFixed(2), consumption: null, reading: null, issue })
      else {
        const own = consumptionForSum(item, period, value, paid, operation)
        created.push({ period, value, source: 'from_sum' })
        rows.push({
          period,
          paid: paid.toFixed(2),
          consumption: isIssue(own) ? null : String(own),
          reading: String(value),
          issue: null,
        })
      }
    }
    if (value !== null) nextReading = value
    next = period
  }
  if (write)
    for (const entry of created)
      readings.push({
        id: uuid(),
        item_id: item.id,
        value: String(entry.value),
        period: entry.period,
        recorded_at: iso(now()),
        day: null,
        zone: null,
        ...(entry.source === 'from_sum' ? { source: 'from_sum' as const } : {}),
      })
  plan.rows = rows.sort((left, right) => left.period.localeCompare(right.period))
  return plan
}

/** The backfill commands; `undefined` when `cmd` is not one. */
export function planBackfill(cmd: string, args: Record<string, unknown> | undefined): unknown {
  const start = (args?.start as BackfillStart | null) ?? null
  if (cmd === 'plan_utility_backfill') return backfill(String(args?.itemId ?? ''), start, false)
  if (cmd === 'apply_utility_backfill') return backfill(String(args?.itemId ?? ''), start, true)
  return undefined
}
