/** The accounts a purchase can be paid from by card: a cashback rule and paying in another currency belong to them (card-fx D4, D9). */
export const PAYING_KINDS: readonly StoreKind[] = ['bank', 'exchange', 'crypto']

export const canPay = (kind: StoreKind): boolean => PAYING_KINDS.includes(kind)
