/** The most places a price may take: a gram of something cheap is 0.00004. */
const MAX_PLACES = 12

/**
 * Decimals of a price per unit: the usual two, and below 1 as many as three significant digits need, without the zeros
 * at the end, so a gram at 0.00004 does not read as 0.00.
 */
export function unitPriceDecimals(value: string | number): number {
  const size = Math.abs(Number(value))
  if (!Number.isFinite(size) || size === 0 || size >= 1) return 2
  const places = Math.min(MAX_PLACES, 2 - Math.floor(Math.log10(size)))
  const digits = size.toFixed(places).split('.')[1]?.replace(/0+$/, '') ?? ''
  return Math.max(2, digits.length)
}
