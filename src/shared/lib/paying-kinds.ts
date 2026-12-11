import { isEngineWallet } from './store-engine'

/** The accounts a purchase can be paid from by card: a cashback rule and paying in another currency belong to them (card-fx D4, D9). */
export const PAYING_KINDS: readonly StoreKind[] = ['bank', 'exchange', 'crypto']

/** Not an account the crypto module reads (D12): its purchase is attached to the operation the module wrote, not entered. */
export const canPay = (store: Pick<Store, 'kind' | 'crypto_account_id'>): boolean =>
  PAYING_KINDS.includes(store.kind) && !isEngineWallet(store)
