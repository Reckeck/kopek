import { decimalCmp, decimalMul, decimalShare, decimalSub } from '@/shared/lib/decimal'

/** The thing a property's valuation is about: its first priced asset (a car or a flat holds one). */
export const valuedOf = (values: PropertyValue[] | undefined): PropertyValue | null => values?.[0] ?? null

/** What the property is worth today: the unit price times the quantity; `null` before any price. */
export function worthNow(value: PropertyValue | null): string | null {
  if (!value?.unit_price) return null
  return decimalMul(value.unit_price, value.quantity)
}

/** The unit price a new whole value stands for (a valuation is per unit), rounded to cents. */
export const unitPriceOf = (total: string, quantity: string): string | null => decimalShare(total, '1', quantity, 2)

/** How the capital moves with the new value: `up`, `down` or `same`, with the size; `null` without both numbers. */
export function capitalMove(now: string | null, next: string): { way: 'up' | 'down' | 'same'; amount: string } | null {
  if (!now || !next.trim()) return null
  const diff = decimalSub(next, now)
  if (diff === null) return null
  const sign = decimalCmp(diff, '0')
  if (sign === 0) return { way: 'same', amount: '0' }
  return { way: sign === 1 ? 'up' : 'down', amount: diff.replace(/^-/, '') }
}

/** «Расти с инфляцией»: the rule with no percent follows the inflation of the valuation's currency. */
export const INFLATION_RULE: RevalueRule = { pct_per_year: null, floor: null }

/** Whether the property already follows inflation (a rule with no percent of its own). */
export const followsInflation = (rule: RevalueRule | null | undefined): boolean =>
  Boolean(rule && rule.pct_per_year == null)
