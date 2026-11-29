import { shallowRef } from 'vue'

import { i18n } from '@/shared/config/i18n'
import { activeLocale } from '@/shared/lib/locale'
import { pluralForm } from '@/shared/lib/plural-form'

/**
 * Loyalty points are an asset the user keeps under a ticker of their own (`ТИНЬКОФФ`). On screen
 * they read as the programme's unit («1 240 бонусов», «300 миль»), never as that ticker used as a
 * currency. The formatter cannot see the store, so the store tree registers every programme here
 * and `moneyParts` asks `loyaltyUnitOf`.
 */

export type LoyaltyUnitName = 'points' | 'miles' | 'coupons'

const programmes = shallowRef<ReadonlyMap<string, LoyaltyUnitName>>(new Map())

/** Remembers the programmes of a store tree; a change re-renders every sum that reads one. */
export function registerLoyaltyPrograms(
  list: ReadonlyArray<{ symbol: string; unit: LoyaltyUnitName | undefined }>,
): void {
  const next = new Map(list.map((entry) => [entry.symbol.toLowerCase(), entry.unit ?? 'points'] as const))
  const current = programmes.value
  const same = next.size === current.size && [...next].every(([symbol, unit]) => current.get(symbol) === unit)
  if (!same) programmes.value = next
}

/** The unit of a programme's points when `code` is one's ticker, otherwise `undefined`. */
export function loyaltyUnitOf(code: string | null | undefined): LoyaltyUnitName | undefined {
  return code ? programmes.value.get(code.toLowerCase()) : undefined
}

/** The unit word that agrees with `amount`: `1 → бонус`, `2 → бонуса`, `5 → бонусов` (`bonus` / `bonuses`). */
export function loyaltyUnitWord(unit: LoyaltyUnitName, amount: number, locale: string = activeLocale.value): string {
  const whole = Number.isInteger(amount) ? Math.abs(amount) : Number.NaN
  const form = Number.isNaN(whole) ? 'other' : pluralForm(whole, locale)
  return i18n.global.t(`loyaltyUnit.word.${unit}.${form}`)
}
