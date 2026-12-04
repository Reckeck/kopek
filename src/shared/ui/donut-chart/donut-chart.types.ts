export interface DonutSlice {
  key: string
  value: number
}

export interface DonutChartProps {
  slices: DonutSlice[]
  /** The spoken summary with the key numbers; the chart is an image for a screen reader. */
  alt: string
}
