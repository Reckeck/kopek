/**
 * A utility's price history (Q93), the same rules as `household::utilities::rates`: each entry holds from its month
 * on, a bill for a month uses the entry in force then; `kind` carries the last entry's values.
 */

type Price = Pick<UtilityRate, 'tariff' | 'formula' | 'amount'>

/** The price part of a kind. */
export function priceOf(kind: UtilityKind): Price {
  if ('metered' in kind) return { tariff: kind.metered.tariff, formula: kind.metered.formula ?? null, amount: null }
  if ('static' in kind) return { tariff: null, formula: null, amount: kind.static.amount }
  return { tariff: null, formula: null, amount: kind.housing.amount }
}

/** Two prices are equal (numbers compared by value, an empty formula is none). */
export function samePrice(left: UtilityKind, right: UtilityKind): boolean {
  const [one, two] = [priceOf(left), priceOf(right)]
  const num = (value: string | null) => (value === null ? null : Number(value))
  const text = (value: string | null) => value?.trim() || null
  return (
    num(one.tariff) === num(two.tariff) &&
    num(one.amount) === num(two.amount) &&
    text(one.formula) === text(two.formula)
  )
}

function variantOf(kind: UtilityKind): string {
  return Object.keys(kind)[0] ?? ''
}

/** The entry in force in `period` (`YYYY-MM`): the last one starting at or before it, else the first one. */
export function rateInForce(item: UtilityItem, period: string): UtilityRate | null {
  const rates = item.rates ?? []
  return [...rates].reverse().find((rate) => rate.from <= period) ?? rates[0] ?? null
}

/** The item as it was priced in `period`. */
export function itemAt(item: UtilityItem, period: string): UtilityItem {
  const rate = rateInForce(item, period)
  if (!rate) return item
  const kind = item.kind
  if ('metered' in kind)
    return {
      ...item,
      kind: { metered: { ...kind.metered, tariff: rate.tariff ?? kind.metered.tariff, formula: rate.formula } },
    }
  if ('static' in kind) return { ...item, kind: { static: { amount: rate.amount ?? kind.static.amount } } }
  return { ...item, kind: { housing: { ...kind.housing, amount: rate.amount ?? kind.housing.amount } } }
}

/** The history `next` gets when it replaces `stored` from month `from` (`null` corrects the price in force now). */
export function nextRates(stored: UtilityItem, next: UtilityKind, from: string | null): UtilityRate[] {
  const rates = stored.rates ?? []
  if (variantOf(stored.kind) !== variantOf(next)) return []
  if (samePrice(stored.kind, next)) return rates
  if (!from) return rates.length ? [...rates.slice(0, -1), { ...priceOf(next), from: rates.at(-1)?.from ?? '' }] : []
  const base = rates.length ? rates : [{ ...priceOf(stored.kind), from: '' }]
  return [...base.filter((rate) => rate.from < from), { ...priceOf(next), from }]
}
