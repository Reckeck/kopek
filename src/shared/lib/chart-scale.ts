export interface AxisScale {
  low: number
  high: number
  ticks: number[]
}

/** A round step for about three ticks over the span: 50 000 for a span of 150 000. */
function niceStep(span: number): number {
  const raw = span / 3
  const power = 10 ** Math.floor(Math.log10(raw))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10
  return nice * power
}

/** The axis of a chart that always shows zero: round ticks from at or under `low` to at or over `high`. */
export function axisScale(low: number, high: number): AxisScale {
  const bottom = Math.min(0, low)
  const top = Math.max(0, high)
  if (top === bottom) return { low: 0, high: 1, ticks: [0, 1] }
  const step = niceStep(top - bottom)
  const first = Math.floor(bottom / step) * step
  const last = Math.ceil(top / step) * step
  const ticks: number[] = []
  for (let value = first; value <= last + step / 2; value += step) ticks.push(Math.round(value * 1e6) / 1e6)
  return { low: first, high: last, ticks }
}

/** Where `value` sits between the axis ends, 0 at the bottom and 1 at the top. */
export function axisShare(scale: AxisScale, value: number): number {
  return (value - scale.low) / (scale.high - scale.low)
}
