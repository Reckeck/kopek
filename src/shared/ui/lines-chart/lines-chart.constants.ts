import type { ChartLegendTone } from '@/shared/ui/chart-legend'

/** Static class names so Tailwind sees them. */
export const LINE_STROKE_CLASS: Record<ChartLegendTone, string> = {
  actual: 'stroke-chart-actual',
  reference: 'stroke-chart-reference',
  income: 'stroke-chart-income',
  over: 'stroke-chart-over',
  bank: 'stroke-chart-bank',
  crypto: 'stroke-chart-crypto',
  property: 'stroke-chart-property',
  accent: 'stroke-chart-accent',
}

export const LINE_FILL_CLASS: Record<ChartLegendTone, string> = {
  actual: 'fill-chart-actual',
  reference: 'fill-chart-reference',
  income: 'fill-chart-income',
  over: 'fill-chart-over',
  bank: 'fill-chart-bank',
  crypto: 'fill-chart-crypto',
  property: 'fill-chart-property',
  accent: 'fill-chart-accent',
}
