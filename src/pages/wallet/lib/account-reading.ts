import type { TxLegView } from '@/shared/lib/transactions'

import { accountCurrency } from './account-facts'

/**
 * What an account's page reads in (Q72): the account's own currency when it holds one fiat currency (or none yet), else
 * the base currency of the totals. `rate` is the core's own valuation of one unit in the base currency (the position's
 * `price_base`), never a rate made up here: 1 for the base reading, 0 while unknown (an empty account).
 */
export interface AccountReading {
  currency: string
  /** The account's sum (with its sub-accounts) in `currency`. */
  amount: string
  /** `currency` is the account's own, not the base: the base equivalent goes under the sum. */
  native: boolean
  rate: number
  /** The same sum in the base currency, for the «≈ 12 300 ₽» line. */
  base: string
  baseCurrency: string
}

type ReadingSource = Pick<StoreOverview, 'store' | 'positions' | 'subtree_positions' | 'subtree_base' | 'base_currency'>

const sameCode = (left: string, right: string) => left.toUpperCase() === right.toUpperCase()

export function accountReading(overview: ReadingSource): AccountReading {
  const baseCurrency = overview.base_currency
  const inBase = { currency: baseCurrency, amount: overview.subtree_base, native: false, rate: 1 }
  const held = overview.subtree_positions.filter((position) => Number(position.quantity) !== 0)
  const codes = new Set(held.map((position) => position.asset.symbol.toUpperCase()))
  const common = { base: overview.subtree_base, baseCurrency }
  if (codes.size === 0) {
    const currency = accountCurrency(overview)
    if (sameCode(currency, baseCurrency)) return { ...inBase, ...common }
    return { currency: currency.toUpperCase(), amount: '0', native: true, rate: 0, ...common }
  }
  const [only] = held
  if (codes.size > 1 || only.asset.chain !== 'fiat' || sameCode(only.asset.symbol, baseCurrency))
    return { ...inBase, ...common }
  const amount = held.reduce((sum, position) => sum + Number(position.quantity), 0)
  return {
    currency: only.asset.symbol.toUpperCase(),
    amount: String(amount),
    native: true,
    rate: Number(only.price_base) || 0,
    ...common,
  }
}

/** A base-currency sum the core gave (a sub-account's value, a day's balance) in the reading's currency. */
export function readingValue(baseValue: number, reading: AccountReading): number {
  if (!reading.native) return baseValue
  return reading.rate > 0 ? baseValue / reading.rate : 0
}

/**
 * The signed worth of one leg in the reading's currency: a leg in the account's own currency is its own amount; any
 * other one is valued in the base currency at its recorded price (a leg without one is taken as already in it), then read
 * back at the core's rate.
 */
export function readingLegValue(
  leg: Pick<TxLegView, 'asset' | 'amount' | 'price_usd'>,
  fxPerUsd: number,
  reading: AccountReading,
): number {
  if (reading.native && leg.asset.chain === 'fiat' && sameCode(leg.asset.symbol, reading.currency))
    return Number(leg.amount)
  const base = Number(leg.amount) * (leg.price_usd ? Number(leg.price_usd) * fxPerUsd : 1)
  return readingValue(base, reading)
}

/** The «≈ 12 300 ₽» line under a sum read in the account's own currency; none for the base reading or an empty account. */
export function readingEquivalent(reading: AccountReading): { amount: string; currency: string } | null {
  if (!reading.native || Number(reading.amount) === 0 || reading.rate <= 0) return null
  return { amount: reading.base, currency: reading.baseCurrency }
}

/**
 * A property reads in the currency it is valued in (Q75/Q72): today's value of its things from the core's own valuation
 * (`property_valuations`: quantity × unit price, in `PropertyValue.currency`). None — the base reading stays — while a
 * thing is unpriced, the things are valued in different currencies, or sub-accounts add money of their own.
 */
export function propertyReading(
  values: readonly Pick<PropertyValue, 'quantity' | 'currency' | 'unit_price'>[],
  overview: Pick<StoreOverview, 'children' | 'subtree_base' | 'base_currency'>,
): AccountReading | null {
  const codes = new Set(values.map((value) => value.currency.trim().toUpperCase()))
  if (!values.length || codes.size !== 1 || overview.children.length) return null
  if (values.some((value) => value.unit_price === null)) return null
  const [currency] = [...codes]
  const amount = values.reduce((sum, value) => sum + Number(value.quantity) * Number(value.unit_price), 0)
  const base = { base: overview.subtree_base, baseCurrency: overview.base_currency }
  if (!currency || sameCode(currency, overview.base_currency))
    return { currency: overview.base_currency, amount: overview.subtree_base, native: false, rate: 1, ...base }
  return {
    currency,
    amount: String(amount),
    native: true,
    rate: amount > 0 ? Number(overview.subtree_base) / amount : 0,
    ...base,
  }
}
