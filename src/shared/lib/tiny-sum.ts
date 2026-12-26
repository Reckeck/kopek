/**
 * A sum as `fmt` shows it, except that a non-zero one which would round to zero at `places` reads as one unit of the
 * last place with a «<» (`<0,01`, `−<0,01`) when `tiny` is on, never as a flat zero.
 */
export function sumText(
  fmt: Intl.NumberFormat,
  numeric: number,
  options: { tiny?: boolean; places: number; signed: boolean },
): string {
  const { tiny, places, signed } = options
  if (!tiny || numeric === 0 || Math.abs(numeric) >= 0.5 * 10 ** -places) return fmt.format(numeric).replace('-', '−')
  const sign = numeric < 0 ? '−' : signed ? '+' : ''
  return `${sign}<${fmt.format(10 ** -places).replace(/^[+\u2212-]/, '')}`
}
