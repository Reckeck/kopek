/** What a meter measures, by its unit: water (m³), power (kWh) or anything else. */
export type MeterIcon = 'water' | 'power' | 'other'

export function meterIconOf(unit: string): MeterIcon {
  const plain = unit.toLowerCase()
  if (plain.includes('м³') || plain.includes('m³') || plain.includes('м3') || plain.includes('m3')) return 'water'
  if (plain.includes('вт') || plain.includes('wh')) return 'power'
  return 'other'
}

/** A meter's row of «Счётчики»: «124 м³ · +4 за месяц», the month's sum, red when unusually high. */
export interface MeterRow {
  item: UtilityItem
  unit: string
  reading: string | null
  consumption: string | null
  amount: string | null
  anomaly: boolean
}

/** The bill month of the trend, else its last month: a meter not read yet still shows where it stands. */
export function meterRowOf(item: UtilityItem, trend: UtilityTrend | undefined, period: string): MeterRow {
  const unit = 'metered' in item.kind ? item.kind.metered.unit : ''
  const months = trend?.months ?? []
  const month = months.find((entry) => entry.period === period) ?? months.at(-1) ?? null
  return {
    item,
    unit,
    reading: month?.reading ?? null,
    consumption: month?.consumption ?? null,
    amount: month ? month.amount : null,
    anomaly: Boolean(trend?.anomaly) && month?.period === months.at(-1)?.period,
  }
}

/** What a bill without a meter costs a month: the fixed sum or the rent. */
export function fixedAmountOf(item: UtilityItem): string {
  if ('static' in item.kind) return item.kind.static.amount
  if ('housing' in item.kind) return item.kind.housing.amount
  return '0'
}

/** Meters first, then the rest, each in the order they were added; only the active ones. */
export function splitItems(items: UtilityItem[]) {
  const active = items.filter((item) => item.active)
  return {
    meters: active.filter((item) => 'metered' in item.kind),
    fixed: active.filter((item) => !('metered' in item.kind)),
  }
}
