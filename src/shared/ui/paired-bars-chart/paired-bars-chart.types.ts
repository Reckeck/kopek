export interface PairedBarsItem {
  label: string
  first: number
  second: number
  /** The point of the line over the bars; none draws no point for this band. */
  net?: number | null
}

export interface PairedBarsChartProps {
  items: PairedBarsItem[]
  /** The spoken summary with the key numbers; the chart is an image for a screen reader. */
  alt: string
}
