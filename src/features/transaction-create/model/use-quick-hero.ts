import { type WritableComputedRef, type Ref, computed } from 'vue'

import { decimalMark } from '@/shared/lib/decimal-mark'

import type { QuickFormState } from '../lib/quick-form'
import type { QuickForeign } from './use-quick-foreign'

/**
 * The amount on top of Quick add. Usually the amount itself (the price of a payment in another currency); while price
 * tags in another currency make the price (purchase-items W1.3) it is what was paid, in the account's asset: typing it
 * is the charge read off the statement, an empty field shows the proposal of the day as its placeholder.
 */
export function useQuickHero(
  form: Ref<QuickFormState>,
  foreign: QuickForeign | undefined,
  amountCode: WritableComputedRef<string>,
) {
  const paidFirst = computed(() => Boolean(foreign?.items.paidFirst.value))
  const amount = computed({
    get: () => {
      if (!paidFirst.value) return form.value.amount
      return form.value.chargedOwn ? form.value.charged : ''
    },
    set: (value: string) => {
      if (!paidFirst.value) {
        form.value.amount = value
        return
      }
      form.value.charged = value
      form.value.chargedOwn = value.trim() !== ''
    },
  })
  const code = computed({
    get: () => (paidFirst.value && foreign ? foreign.chargeCode.value : amountCode.value),
    set: (value: string) => {
      if (paidFirst.value && foreign) foreign.chargeCode.value = value
      else amountCode.value = value
    },
  })
  return {
    paidFirst,
    amount,
    code,
    /** The charge is in one of the account's own assets: the segment offers only them. */
    currencies: computed(() => (paidFirst.value ? foreign?.chargeCodes.value : undefined)),
    placeholder: computed(() =>
      paidFirst.value && foreign?.proposal.value ? foreign.proposal.value.replace('.', decimalMark()) : undefined,
    ),
  }
}
