/**
 * Q61: a parent whose own balance («Основной») is switched off is only a group of its sub-accounts (`Store.group_only`).
 * The core books nothing on it (V17, `STORE_GROUP_ONLY`), so no picker offers it, no reconcile or transfer starts on it,
 * and its page shows no «Основной» line. The one predicate every such place asks.
 */
export const isGroupOnly = (store: Pick<Store, 'group_only'> | null | undefined): boolean => Boolean(store?.group_only)

/** Whether anything lies on the account itself (its own positions, open futures included), not in its sub-accounts. */
export const holdsOwnMoney = (overview: Pick<StoreOverview, 'positions' | 'open_positions'>): boolean =>
  [...overview.positions, ...overview.open_positions].some((position) => Number(position.quantity) !== 0)
