import { countsInLeftToday } from '@/entities/store'

/**
 * What the account's settings already decide about where it shows (board «Учёт»): there are no
 * switches of their own in the vault yet, so each one follows the rule the app applies today —
 * «Можно потратить» counts everyday money, Home and capital take every live account but bonus
 * programmes, Home only the top-level ones.
 */
export function accountFacts(store: Pick<Store, 'kind' | 'purpose' | 'archived' | 'parent_id'>) {
  const live = store.kind !== 'loyalty' && !store.archived
  return { leftToday: countsInLeftToday(store), home: live && !store.parent_id, capital: live }
}

export const ACCOUNT_FACT_KEYS = ['leftToday', 'home', 'capital'] as const
export type AccountFactKey = (typeof ACCOUNT_FACT_KEYS)[number]

/** The facts split for the caption of «Учёт» (owner 07.12: a line, not switches that cannot be flipped). */
export function accountFactsSplit(facts: Record<AccountFactKey, boolean>): {
  counted: AccountFactKey[]
  left: AccountFactKey[]
} {
  return {
    counted: ACCOUNT_FACT_KEYS.filter((key) => facts[key]),
    left: ACCOUNT_FACT_KEYS.filter((key) => !facts[key]),
  }
}

/**
 * The account's one currency: the asset it is bound to, else a property's `PropertyInfo.currency`, else its largest
 * position that is money (what it holds now wins), else the currency it is kept in (`Store.currency`, Q72: an empty
 * account made in baht), else the base currency. A property's own thing (a flat, a car: an asset with no network) is
 * never a currency.
 */
export function accountCurrency(
  overview: Pick<StoreOverview, 'store' | 'positions' | 'subtree_positions' | 'base_currency'>,
): string {
  const binding = overview.store.binding
  if (typeof binding === 'object' && binding && 'asset' in binding) return binding.asset.symbol
  const valued = overview.store.kind === 'property' ? overview.store.property?.currency?.trim() : ''
  if (valued) return valued.toUpperCase()
  const money = (list: readonly StorePosition[]) => list.filter((position) => position.asset.chain !== null)
  const positions = money(overview.positions).length ? money(overview.positions) : money(overview.subtree_positions)
  const largest = [...positions].sort((left, right) => Number(right.value_base) - Number(left.value_base))[0]
  if (largest) return largest.asset.symbol
  return overview.store.currency?.trim().toUpperCase() || overview.base_currency
}
