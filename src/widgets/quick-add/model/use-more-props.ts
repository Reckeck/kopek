import { type ComputedRef, type Ref, computed } from 'vue'

import { type QuickFormState, isForeignPayment } from '@/features/transaction-create'

import { type MoreContext, quickContactSide } from '../lib/quick-more'
import { useMoreContext } from './use-more-context'

/** What «Ещё» reads from the form beside its own values: the kind, the wallets' limits and the messages under its fields. */
export interface MoreProps {
  kind: QuickFormState['kind']
  contactSide: boolean
  context: MoreContext
  feeError?: string
  /** What the typed amount is in: the price of a foreign payment (taxes stay in its currency), else the paid amount. */
  money: { paid: string; symbol: string }
  taxesError?: string
  withheldError?: string
}

/** The props of `QuickMoreSheet`, one place for both of its uses (the form's chip and the edit form's row). */
export function useMoreProps(
  form: Ref<QuickFormState>,
  asset: Ref<AssetRef | null>,
  errorOf: (field: 'fee' | 'taxes' | 'withheld') => string | undefined,
): ComputedRef<MoreProps> {
  const context = useMoreContext(() => [form.value.storeId, form.value.toStoreId])
  return computed(() => ({
    kind: form.value.kind,
    contactSide: quickContactSide(form.value),
    context: context.value,
    feeError: errorOf('fee'),
    taxesError: errorOf('taxes'),
    withheldError: errorOf('withheld'),
    money: {
      paid: form.value.amount,
      symbol: isForeignPayment(form.value) ? form.value.priceCode.toUpperCase() : (asset.value?.symbol ?? ''),
    },
  }))
}
