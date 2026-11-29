import { dealRate, gotAtRate, isMarket, rateDeviation } from '@/shared/lib/exchange-rate'

/** What the exchange form holds that the rate ties together: the two amounts and the own rate (blank — none). */
export interface RateState {
  gave: string
  got: string
  rate: string
}

/** What a change asks to write back: a recomputed got amount, a dropped own rate, and the got amount last written. */
export interface RatePatch {
  got?: string
  rate?: string
  written?: string
}

/**
 * Keeps an exchange's amounts and its own rate in step (Q81): an own rate set — what is got follows the given amount;
 * the got amount typed by hand (not the one written here, `written`) — the own rate goes and the two amounts make the
 * rate. Without an own rate nothing is recomputed. `places` are the got currency's.
 */
export function syncRate(before: RateState, after: RateState, written: string, places: number): RatePatch {
  if (after.rate !== before.rate) return { written: after.got }
  if (!after.rate) return {}
  if (after.gave !== before.gave) {
    const got = gotAtRate(after.gave, after.rate, places)
    return { got, written: got }
  }
  if (after.got !== before.got && after.got !== written) return { rate: '' }
  return {}
}

/** Where the rate the field shows comes from: typed by the user, the market's, the two amounts', or none yet. */
export type RateSource = 'own' | 'market' | 'deal' | 'none'

export interface RateLine {
  value: string | null
  source: RateSource
  /** Percent off the market rate (`1.5`, `-1.5`) of an own rate or a deal; `null` at the market or without one. */
  deviation: string | null
}

/** The rate the field shows and what it says under it. */
export function rateLine(input: RateState & { market: string | null }): RateLine {
  const { rate, gave, got, market } = input
  if (rate) return { value: rate, source: 'own', deviation: rateDeviation(rate, market) }
  const deal = dealRate(gave, got)
  if (deal) {
    if (isMarket(deal, market)) return { value: deal, source: 'market', deviation: null }
    return { value: deal, source: 'deal', deviation: rateDeviation(deal, market) }
  }
  return market
    ? { value: market, source: 'market', deviation: null }
    : { value: null, source: 'none', deviation: null }
}
