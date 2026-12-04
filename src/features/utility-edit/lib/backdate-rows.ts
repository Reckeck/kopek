import { itemAt, priceOf } from '@/shared/lib/utility-rates'
import { shiftPeriod } from '@/shared/lib/utility-period'

/** The key of a one-rate meter's reading in `BackdateRow.readings`. */
export const SINGLE_ZONE = ''

/** One past month in «За прошлые месяцы…» (Q93b): what the meter read or what the bill was. */
export interface BackdateRow {
  period: string
  /** Metered: the reading per zone (`SINGLE_ZONE` for a one-rate meter), as typed. */
  readings: Record<string, string>
  /** Fixed or rent: the month's amount, as typed. */
  amount: string
  /** Already paid: shown filled and skipped. */
  paid: boolean
}

/** The zones a row asks for: the meter's zones, or the one reading of a one-rate meter; none for a fixed bill. */
export function zonesOf(item: UtilityItem): string[] {
  if (!('metered' in item.kind)) return []
  const zones = item.kind.metered.zones.map((zone) => zone.trim()).filter(Boolean)
  return zones.length ? zones : [SINGLE_ZONE]
}

function readingsOf(item: UtilityItem, month: UtilityMonth | undefined): Record<string, string> {
  return Object.fromEntries(
    zonesOf(item).map((zone) => {
      if (zone === SINGLE_ZONE) return [zone, month?.reading ?? '']
      return [zone, month?.zones.find((part) => part.zone === zone)?.reading ?? '']
    }),
  )
}

function amountOf(item: UtilityItem, period: string, month: UtilityMonth | undefined): string {
  if ('metered' in item.kind) return ''
  if (month?.payments.length) return month.amount
  return priceOf(itemAt(item, period).kind).amount ?? ''
}

/**
 * The months from `from` up to and including the bill on screen (`current`), oldest first, filled with what is there:
 * a month's readings, a paid month's amount (it is skipped), else the price in force then.
 */
export function buildBackdateRows(
  item: UtilityItem,
  trend: UtilityTrend | null,
  from: string,
  current: string,
): BackdateRow[] {
  const rows: BackdateRow[] = []
  for (let period = from; period <= current; period = shiftPeriod(period, 1)) {
    const month = trend?.months.find((entry) => entry.period === period)
    rows.push({
      period,
      readings: readingsOf(item, month),
      amount: amountOf(item, period, month),
      paid: Boolean(month?.payments.length),
    })
  }
  return rows
}

/** The last reading of each zone before `period`, from the item's history: the floor a typed reading must reach. */
export function readingsBefore(
  item: UtilityItem,
  trend: UtilityTrend | null,
  period: string,
): Record<string, number | null> {
  const before = (trend?.months ?? []).filter((month) => month.period < period)
  return Object.fromEntries(
    zonesOf(item).map((zone) => {
      const values = before
        .map((month) =>
          zone === SINGLE_ZONE ? month.reading : (month.zones.find((part) => part.zone === zone)?.reading ?? null),
        )
        .filter((value): value is string => value !== null && value !== '')
      return [zone, values.length ? Number(values.at(-1)) : null]
    }),
  )
}

/** What the run sends: the unpaid rows that carry something. */
export function backdateInput(
  item: UtilityItem,
  rows: BackdateRow[],
  readingsOnly: boolean,
  storeId: string | null,
): BackdateUtilityInput {
  const metered = 'metered' in item.kind
  const zoned = zonesOf(item).some((zone) => zone !== SINGLE_ZONE)
  return {
    item_id: item.id,
    readings_only: readingsOnly,
    store_id: storeId,
    rows: rows
      .filter((row) => !row.paid)
      .filter((row) => (metered ? Object.values(row.readings).some((value) => value.trim()) : row.amount.trim()))
      .map((row) => ({
        period: row.period,
        reading: metered && !zoned ? row.readings[SINGLE_ZONE].trim() || null : null,
        zone_readings: zoned
          ? Object.entries(row.readings)
              .filter(([, value]) => value.trim())
              .map(([zone, reading]) => ({ zone, reading: reading.trim() }))
          : [],
        amount: metered ? null : row.amount.trim(),
      })),
  }
}
