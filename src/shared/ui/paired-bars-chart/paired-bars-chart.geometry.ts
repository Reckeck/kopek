import { axisScale, axisShare } from '@/shared/lib/chart-scale'

import type { PairedBarsItem } from './paired-bars-chart.types'

export const PAIRED_BARS = { height: 200, left: 50, right: 6, top: 10, bottom: 24, maxBar: 18 } as const

export interface BarRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PairedBand {
  center: number
  label: string
  first: BarRect
  second: BarRect
  net: { x: number; y: number } | null
}

export interface PairedBarsGeometry {
  width: number
  zero: number
  ticks: { value: number; y: number }[]
  bands: PairedBand[]
  netPath: string
}

/**
 * Two bars a month on a shared axis from the lowest net (or zero) to the tallest bar, and the net line over them.
 * The width follows the box; the height is fixed.
 */
export function pairedBarsGeometry(items: PairedBarsItem[], width: number): PairedBarsGeometry {
  const { height, left, right, top, bottom, maxBar } = PAIRED_BARS
  const values = items.flatMap((item) => [item.first, item.second])
  const nets = items.flatMap((item) => (item.net === null || item.net === undefined ? [] : [item.net]))
  const scale = axisScale(Math.min(0, ...nets), Math.max(0, ...values, ...nets))
  const plotHeight = height - top - bottom
  const plotWidth = Math.max(1, width - left - right)
  const yOf = (value: number) => top + (1 - axisShare(scale, value)) * plotHeight
  const zero = yOf(0)
  const band = items.length ? plotWidth / items.length : plotWidth
  const barWidth = Math.max(2, Math.min(maxBar, band * 0.34))
  const rect = (barLeft: number, value: number): BarRect => ({
    x: barLeft,
    y: yOf(Math.max(value, 0)),
    width: barWidth,
    height: Math.abs(yOf(value) - zero),
  })
  const bands = items.map((item, index): PairedBand => {
    const center = left + band * index + band / 2
    const hasNet = item.net !== null && item.net !== undefined
    return {
      center,
      label: item.label,
      first: rect(center - barWidth - 1, item.first),
      second: rect(center + 1, item.second),
      net: hasNet ? { x: center, y: yOf(item.net as number) } : null,
    }
  })
  const points = bands.flatMap((entry) => (entry.net ? [entry.net] : []))
  return {
    width,
    zero,
    ticks: scale.ticks.map((value) => ({ value, y: yOf(value) })),
    bands,
    netPath: points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' '),
  }
}
