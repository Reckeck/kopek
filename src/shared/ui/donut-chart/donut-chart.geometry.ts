import type { DonutSlice } from './donut-chart.types'

export const DONUT = { size: 180, outer: 70, inner: 46 } as const

export interface DonutArc {
  key: string
  path: string
  share: number
}

const point = (radius: number, angle: number) => {
  const centre = DONUT.size / 2
  return [centre + radius * Math.sin(angle), centre - radius * Math.cos(angle)] as const
}

/** One ring segment from `start` to `end` (radians clockwise from the top); a whole ring is nudged short of a turn. */
function ring(start: number, end: number): string {
  const sweep = Math.min(end, start + Math.PI * 2 - 1e-4)
  const large = sweep - start > Math.PI ? 1 : 0
  const [outerStartX, outerStartY] = point(DONUT.outer, start)
  const [outerEndX, outerEndY] = point(DONUT.outer, sweep)
  const [innerEndX, innerEndY] = point(DONUT.inner, sweep)
  const [innerStartX, innerStartY] = point(DONUT.inner, start)
  return [
    `M${outerStartX.toFixed(2)},${outerStartY.toFixed(2)}`,
    `A${DONUT.outer},${DONUT.outer} 0 ${large} 1 ${outerEndX.toFixed(2)},${outerEndY.toFixed(2)}`,
    `L${innerEndX.toFixed(2)},${innerEndY.toFixed(2)}`,
    `A${DONUT.inner},${DONUT.inner} 0 ${large} 0 ${innerStartX.toFixed(2)},${innerStartY.toFixed(2)}Z`,
  ].join(' ')
}

/** The ring's segments from the top, clockwise, each with its share of the whole (0..1); empty slices are left out. */
export function donutArcs(slices: DonutSlice[]): DonutArc[] {
  const kept = slices.filter((slice) => slice.value > 0)
  const total = kept.reduce((sum, slice) => sum + slice.value, 0)
  let start = 0
  return kept.map((slice) => {
    const share = slice.value / total
    const end = start + share * Math.PI * 2
    const arc = { key: slice.key, path: ring(start, end), share }
    start = end
    return arc
  })
}
