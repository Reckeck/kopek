import type { QuickSaveInput } from '../model/use-quick-save'

/**
 * A plain payment with a cashback line saves as one action (`add_purchase_with_cashback`); anything else (a plan, a
 * template, a split income, a non-payment) saves as it was.
 */
export function withCashback(save: QuickSaveInput, cashback: CashbackBooking | null): QuickSaveInput {
  if (!cashback || !('type' in save) || save.type !== 'payment') return save
  return { purchase: { input: save, cashback } }
}
