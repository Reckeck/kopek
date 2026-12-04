/** Past months of a utility (Q93b), like `plan_backdate_utility` in Rust: readings at the month end and one
 * payment per month not paid yet, priced as the item was then; a second run writes nothing. */

import { fail, iso, now, readings, utilities, uuid } from './state'
import type { PlanningMockContext } from './state'
import { monthPeriod, payeeOf, paymentsOf } from './utility-calc'
import { meterBill } from './utility-formula'
import { itemAt } from '@/shared/lib/utility-rates'

const monthEnd = (period: string) => {
  const [year, month] = period.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function payDate(item: UtilityItem, period: string, ctx: PlanningMockContext): string {
  const payDay = ctx.stores.find((store) => store.id === item.property_id)?.property?.utilities_pay_day ?? null
  const day = Math.min(payDay ?? monthEnd(period), monthEnd(period))
  const wanted = `${period}-${String(day).padStart(2, '0')}T12:00:00Z`
  const today = iso(now())
  return wanted > today ? today : wanted
}

function typedReadings(row: BackdateUtilityRow) {
  if (row.zone_readings.length) return row.zone_readings.map(({ zone, reading }) => ({ zone, reading }))
  return row.reading ? [{ zone: null as string | null, reading: row.reading }] : []
}

function recordReading(item: UtilityItem, period: string, zone: string | null, value: string): MeterReading | null {
  const own = readings.filter((entry) => entry.item_id === item.id && entry.zone === zone)
  const same = own.find((entry) => entry.period === period)
  if (same && Number(same.value) === Number(value)) return null
  const before = own
    .filter((entry) => entry.period < period)
    .sort((left, right) => (left.period < right.period ? -1 : 1))
  const last = before.at(-1)
  if (last && Number(value) < Number(last.value)) fail(`the reading is below an earlier one (${last.value})`)
  if (same) readings.splice(readings.indexOf(same), 1)
  const reading: MeterReading = {
    id: uuid(),
    item_id: item.id,
    value,
    period,
    recorded_at: iso(now()),
    day: monthEnd(period),
    zone,
  }
  readings.push(reading)
  return reading
}

function monthAmount(item: UtilityItem, row: BackdateUtilityRow): number {
  if (row.amount) return Number(row.amount)
  const priced = itemAt(item, row.period)
  if ('static' in priced.kind) return Number(priced.kind.static.amount)
  if ('housing' in priced.kind) return Number(priced.kind.housing.amount)
  const zoneReading = (zone: string | null) => {
    const own = readings
      .filter((entry) => entry.item_id === item.id && entry.zone === zone && entry.period <= row.period)
      .sort((left, right) => (left.period < right.period ? -1 : 1))
    const current = own.at(-1)
    const previous = own.at(-2)
    return current?.period === row.period && previous
      ? { zone, previous: previous.value, current: current.value }
      : null
  }
  const zones = typedReadings(row).map(({ zone }) => zoneReading(zone))
  if (!zones.length || zones.some((zone) => zone === null)) return 0
  return meterBill(priced, zones as FormulaZoneReading[])
}

function payment(
  item: UtilityItem,
  storeId: string,
  amount: number,
  ts: string,
  month: string,
  ctx: PlanningMockContext,
) {
  const code = item.currency.toUpperCase()
  const tx = ctx.transactionFrom(
    {
      type: 'payment',
      common: {
        timestamp: ts,
        comment: item.name,
        categories: [item.category],
        flow_id: null,
        contact_id: payeeOf(item),
        price_usd: null,
        fx_override: null,
        price: null,
        price_currency: null,
      },
      store_id: storeId,
      asset: { symbol: code, name: code, coingecko_id: null, chain: 'fiat', contract: null },
      amount: String(Math.round(amount * 100) / 100),
      fee: null,
      to: null,
      details: { cash_breakdown: null, unit_price: null, network: null, tx_hash: null },
    } as TransactionInput,
    ts,
  )
  if ('payment' in tx) {
    tx.payment.meta.utility_item_id = item.id
    tx.payment.meta.period = monthPeriod(month)
  }
  ctx.transactions.push(tx)
  return tx
}

export function backdateUtility(input: BackdateUtilityInput, ctx: PlanningMockContext): BackdateUtilityResult {
  const item = utilities.find((entry) => entry.id === input.item_id) ?? fail('not found', 'MISSING')
  const paid = paymentsOf(item)
  const storeId = item.store_id || input.store_id || ''
  const done: BackdateUtilityResult = { readings: [], payments: [] }
  const rows = [...input.rows].sort((left, right) => (left.period < right.period ? -1 : 1))
  for (const row of rows) {
    if (paid.has(row.period)) continue
    for (const { zone, reading } of typedReadings(row)) {
      const saved = recordReading(item, row.period, zone, reading)
      if (saved) done.readings.push(saved)
    }
    if (input.readings_only) continue
    const amount = monthAmount(item, row)
    if (amount <= 0) continue
    if (!storeId) fail(`${item.name}: pick the store to pay from`)
    done.payments.push(payment(item, storeId, amount, payDate(item, row.period, ctx), row.period, ctx))
  }
  return done
}

export function undoUtilityBackdate(ids: string[], ctx: PlanningMockContext) {
  for (let index = ctx.transactions.length - 1; index >= 0; index--) {
    const tx = ctx.transactions[index]
    const meta = 'payment' in tx ? tx.payment.meta : null
    if (meta && ids.includes(meta.id)) ctx.transactions.splice(index, 1)
  }
  for (let index = readings.length - 1; index >= 0; index--) {
    if (ids.includes(readings[index].id)) readings.splice(index, 1)
  }
  return {}
}
