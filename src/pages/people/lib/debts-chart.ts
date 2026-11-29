import type { DebtMonth } from './debts-history'

/** Chart/Debts by month (boards 858694, 1013997), in px: label column 56, 62 over the plot for the readout, month names under it. */
export const DEBTS_CHART = { width: 318, height: 210, left: 56, right: 10, top: 62, bottom: 22, bar: 18 } as const

export interface DebtsBar {
  month: string
  /** Centre of the month's slot. */
  x: number
  up: { y: number; height: number }
  down: { y: number; height: number }
  /** The balance dot. */
  dot: { x: number; y: number }
}

export interface DebtsGeometry {
  width: number
  ticks: { value: number; y: number }[]
  zero: number
  bars: DebtsBar[]
  line: string
}

/** A round step for about two ticks each side: 10 000 for 14 000. */
function niceStep(span: number): number {
  const raw = span / 2
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10
  return nice * power
}

/**
 * Two bars a month (owed to me up and green, what I owe down and red, side by side) and the balance as a line through
 * dots over the pair; the scale is the same both sides of zero.
 */
export function debtsGeometry(months: readonly DebtMonth[], width: number = DEBTS_CHART.width): DebtsGeometry | null {
  if (!months.length) return null
  const high = Math.max(...months.flatMap((month) => [month.owedToMe, month.iOwe, Math.abs(month.balance)]), 1)
  const step = niceStep(high)
  const reach = Math.ceil(high / step) * step
  const plotWidth = width - DEBTS_CHART.left - DEBTS_CHART.right
  const plotHeight = DEBTS_CHART.height - DEBTS_CHART.top - DEBTS_CHART.bottom
  const yAt = (value: number) => DEBTS_CHART.top + ((reach - value) / (2 * reach)) * plotHeight
  const zero = yAt(0)
  const slot = plotWidth / months.length
  const bars = months.map((month, index) => {
    const center = DEBTS_CHART.left + slot * (index + 0.5)
    const upHeight = zero - yAt(month.owedToMe)
    const downHeight = yAt(-month.iOwe) - zero
    return {
      month: month.month,
      x: center,
      up: { y: zero - upHeight, height: upHeight },
      down: { y: zero, height: downHeight },
      dot: { x: center, y: yAt(month.balance) },
    }
  })
  const ticks: DebtsGeometry['ticks'] = []
  for (let value = reach; value >= -reach; value -= step) ticks.push({ value, y: yAt(value) })
  const line = bars.map((entry, index) => `${index ? 'L' : 'M'}${entry.dot.x},${entry.dot.y}`).join('')
  return { width, ticks, zero, bars, line }
}

/** The month under `pointX` (px). */
export function debtsMonthAt(pointX: number, count: number, width: number = DEBTS_CHART.width): number {
  const plotWidth = width - DEBTS_CHART.left - DEBTS_CHART.right
  return Math.min(count - 1, Math.max(0, Math.floor(((pointX - DEBTS_CHART.left) / plotWidth) * count)))
}

/** Width of one bar for `count` months drawn `width` wide. */
export function debtsBarWidth(count: number, width: number = DEBTS_CHART.width): number {
  const slot = (width - DEBTS_CHART.left - DEBTS_CHART.right) / Math.max(count, 1)
  return Math.min(DEBTS_CHART.bar, slot / 2 - 2)
}
