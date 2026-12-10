import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useDayRates } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { txMeta } from '@/shared/lib/transactions'

/** The query root of a payment's cost: a vault change (an edit, a cashback) and a rate that arrived read it again. */
export const PAYMENT_COST_KEY = 'payment-cost'

/**
 * `get_payment_cost` of a payment with a price (card-fx D5, D6), after asking for the rate of the payment's own day.
 * `null` for any other operation: nothing is asked.
 */
export function usePaymentCost(tx: MaybeRefOrGetter<Transaction>) {
  const payment = computed(() => {
    const current = toValue(tx)
    return 'payment' in current && current.payment.meta.receipt ? current.payment : null
  })
  useDayRates(
    () =>
      payment.value?.meta.receipt
        ? {
            currencies: [payment.value.meta.receipt.currency, payment.value.asset.symbol],
            moment: payment.value.meta.timestamp,
          }
        : null,
    [PAYMENT_COST_KEY],
  )
  return useQuery({
    queryKey: computed(() => [PAYMENT_COST_KEY, payment.value ? txMeta(toValue(tx)).id : '']),
    queryFn: () => call<PaymentCost | null>('get_payment_cost', { txId: txMeta(toValue(tx)).id }),
    enabled: computed(() => payment.value !== null),
    // The previous figures stay while this payment's refresh (rule 17), never another payment's.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === (payment.value ? txMeta(toValue(tx)).id : '') ? previous : undefined,
  })
}
