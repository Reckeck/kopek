import type { ChartLegendTone } from '@/shared/ui/chart-legend'

export interface LinesSeries {
  key: string
  label: string
  /** One per x position; `null` leaves a gap (a day that has not come yet). */
  values: (number | null)[]
  tone: ChartLegendTone
  dashed?: boolean
}

export interface LinesChartProps {
  series: LinesSeries[]
  /** The ticks under the axis: the position they stand at and their text. */
  ticks: { index: number; text: string }[]
  /** The position the readout rests on while nothing is pointed at (today). */
  restIndex?: number | null
  /** The readout's heading for a position. */
  headingOf: (index: number) => string
  valueText: (value: number) => string
  /** The spoken summary with the key numbers; the chart is an image for a screen reader. */
  alt: string
}
