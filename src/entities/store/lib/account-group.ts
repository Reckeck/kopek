/** The account groups of the accounts screen (mockup «10 Accounts»), in the phone's order. */
export type AccountGroupKey = 'everyday' | 'savings' | 'crypto' | 'property' | 'other'

export const ACCOUNT_GROUP_ORDER: AccountGroupKey[] = ['everyday', 'savings', 'crypto', 'property', 'other']

/** Crypto wallets and exchanges, then property, go by kind; the rest by what the money is for. */
export function accountGroupOf(store: Pick<Store, 'kind' | 'purpose'>): AccountGroupKey {
  if (store.kind === 'crypto' || store.kind === 'exchange') return 'crypto'
  if (store.kind === 'property') return 'property'
  if (store.purpose === 'everyday' || store.purpose === 'savings') return store.purpose
  return 'other'
}

/** Whether spending from the account counts in «Можно потратить сегодня»: everyday money that is not a debt. */
export function countsInLeftToday(store: Pick<Store, 'kind' | 'purpose'>): boolean {
  return store.purpose === 'everyday' && store.kind !== 'liability'
}
