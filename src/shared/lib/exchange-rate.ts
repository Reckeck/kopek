import { decimalCmp, decimalShare, decimalSub, parseDecimal } from './decimal'

/**
 * The rate of an exchange (Q81) as decimal strings, never floats: the stored rate (`rate_override` of an exchange) is
 * what was given for one unit got — 93.75 ₽ for 1 USDT. A rate under one (1 ₽ = 0.0108 USDT) reads the other way
 * round on screen: 1 USDT = 92.4 ₽ given as 1 of the given currency.
 */
const RATE_PLACES = 8
const STORED_PLACES = 12
const SHOWN_PLACES = 4
const PERCENT_PLACES = 1

/** A positive rate from a typed text or a price source's float (`92.39999999999999` → `92.4`); `null` otherwise. */
export function readRate(raw: string | null | undefined): string | null {
  const value = parseDecimal(raw ?? '')
  if (value === null || decimalCmp(value, '0') !== 1) return null
  return decimalShare(value, '1', '1', RATE_PLACES)
}

/** The rate the two amounts make: given for one got; `null` until both are positive. */
export function dealRate(gave: string, got: string): string | null {
  const given = readAmount(gave)
  const received = readAmount(got)
  return given && received ? decimalShare(given, '1', received, RATE_PLACES) : null
}

/** What `gave` gets at `rate`, with `places` of the got currency; `''` when either is not a positive number. */
export function gotAtRate(gave: string, rate: string, places: number): string {
  const given = readAmount(gave)
  const value = parseDecimal(rate)
  if (!given || value === null || decimalCmp(value, '0') !== 1) return ''
  return decimalShare(given, '1', value, places) ?? ''
}

/** Whether the rate is shown the other way round (it is under one). */
export function rateInverted(rate: string | null): boolean {
  return rate !== null && decimalCmp(rate, '1') === -1
}

/** One divided by the rate, kept precise enough to come back as typed. */
export function invertRate(rate: string): string | null {
  return decimalShare('1', '1', rate, STORED_PLACES)
}

/** The stored rate as the field shows it: `inverted` — per one of the given currency. */
export function shownRate(rate: string, inverted: boolean): string {
  const value = inverted ? invertRate(rate) : rate
  return value ? (decimalShare(value, '1', '1', SHOWN_PLACES) ?? '') : ''
}

/** What the user typed into the field as the stored rate; `null` while it is not a positive number. */
export function typedRate(text: string, inverted: boolean): string | null {
  const value = parseDecimal(text)
  if (value === null || decimalCmp(value, '0') !== 1) return null
  return inverted ? invertRate(value) : value
}

/** How far the rate is from the market one, in percent of it (`1.5`: given 1.5 % more per unit); `null` without a market. */
export function rateDeviation(rate: string, market: string | null): string | null {
  if (!market || decimalCmp(market, '0') !== 1) return null
  const diff = decimalSub(rate, market)
  return diff === null ? null : decimalShare(diff, '100', market, PERCENT_PLACES)
}

/** A rate within the rounding of a tenth of a percent from the market one counts as the market. */
export function isMarket(rate: string, market: string | null): boolean {
  const deviation = rateDeviation(rate, market)
  return deviation !== null && decimalCmp(deviation, '0') === 0
}

function readAmount(raw: string): string | null {
  const value = parseDecimal(raw)
  return value !== null && decimalCmp(value, '0') === 1 ? value : null
}
