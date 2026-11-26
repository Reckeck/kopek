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

/** The account's one currency: the asset it is bound to, else its largest position, else the base currency. */
export function accountCurrency(
  overview: Pick<StoreOverview, 'store' | 'positions' | 'subtree_positions' | 'base_currency'>,
): string {
  const binding = overview.store.binding
  if (typeof binding === 'object' && binding && 'asset' in binding) return binding.asset.symbol
  const positions = overview.positions.length ? overview.positions : overview.subtree_positions
  const largest = [...positions].sort((left, right) => Number(right.value_base) - Number(left.value_base))[0]
  return largest?.asset.symbol ?? overview.base_currency
}
