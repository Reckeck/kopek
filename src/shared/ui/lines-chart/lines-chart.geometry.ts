import { axisScale, axisShare } from '@/shared/lib/chart-scale'

import type { LinesSeries } from './lines-chart.types'

export const LINES = { height: 190, left: 50, right: 8, top: 12, bottom: 24 } as const

export interface LinesGeometry {
  width: number
  ticks: { value: number; y: number }[]
  /** Per series: its path (broken at gaps) and the point of every position. */
  lines: { key: string; path: string; points: ({ x: number; y: number } | null)[] }[]
  xOf: (index: number) => number
  count: number
}

/** The positions are spread evenly over the plot, so two series of different length share the same x. */
export function linesGeometry(series: LinesSeries[], width: number): LinesGeometry {
  const { height, left, right, top, bottom } = LINES
  const numbers = series.flatMap((line) => line.values.filter((value): value is number => value !== null))
  const scale = axisScale(Math.min(0, ...numbers), Math.max(0, ...numbers))
  const count = Math.max(1, ...series.map((line) => line.values.length))
  const plotWidth = Math.max(1, width - left - right)
  const plotHeight = height - top - bottom
  const xOf = (index: number) => left + (count > 1 ? (index / (count - 1)) * plotWidth : plotWidth / 2)
  const yOf = (value: number) => top + (1 - axisShare(scale, value)) * plotHeight
  const lines = series.map((line) => {
    const points = line.values.map((value, index) => (value === null ? null : { x: xOf(index), y: yOf(value) }))
    let path = ''
    let pen = false
    for (const spot of points) {
      if (!spot) {
        pen = false
        continue
      }
      path += `${pen ? 'L' : 'M'}${spot.x.toFixed(1)},${spot.y.toFixed(1)} `
      pen = true
    }
    return { key: line.key, path: path.trim(), points }
  })
  return { width, ticks: scale.ticks.map((value) => ({ value, y: yOf(value) })), lines, xOf, count }
}

/** The position under a pointer `offset` px from the left edge of an element `width` px wide. */
export function positionAt(offset: number, count: number, width: number): number {
  const { left, right } = LINES
  const plot = Math.max(1, width - left - right)
  const index = Math.round(((offset - left) / plot) * (count - 1))
  return Math.min(count - 1, Math.max(0, index))
}
