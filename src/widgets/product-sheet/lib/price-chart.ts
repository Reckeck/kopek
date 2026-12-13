import type { LinesSeries } from '@/shared/ui/lines-chart'

/**
 * The small price chart of a product page (purchase-items W2.5): one currency's history as a line, the price of one unit
 * when the quantity was said, else the price of the line. The chart is a picture of the list under it, so a history of
 * one purchase draws none.
 */
export interface PriceChart {
  series: LinesSeries[]
  ticks: { index: number; text: string }[]
  dates: string[]
}

/** What one purchase cost per unit, else in all. */
export const pointPrice = (point: Pick<ProductPricePoint, 'price' | 'unit_price'>) => point.unit_price ?? point.price

export function priceChart(
  history: ProductPriceHistory | undefined,
  label: string,
  dateText: (iso: string) => string,
): PriceChart | null {
  const points = history?.points ?? []
  if (points.length < 2) return null
  const values = points.map((point) => Number(pointPrice(point)))
  const last = points.length - 1
  return {
    series: [{ key: 'price', label, values, tone: 'actual' }],
    ticks: [
      { index: 0, text: dateText(points[0]?.date ?? '') },
      { index: last, text: dateText(points[last]?.date ?? '') },
    ],
    dates: points.map((point) => point.date),
  }
}
