import { computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { mismatchOf, summaryOfMonth } from '../lib/meter-sum'

/**
 * The meter behind one utility payment (`utility_tx_meter`), computed on read, so a payment written before any reading
 * existed has it too; `null` data = the payment is not of a meter. The sheet and the card refresh together: every
 * vault change invalidates both queries.
 */
export function useTxMeter(txId: () => string, currency: () => string, enabled: () => boolean) {
  const query = useQuery({
    queryKey: computed(() => ['utility-month-meter', 'tx', txId()]),
    queryFn: () => call<UtilityMonthMeter | null>('utility_tx_meter', { txId: txId() }),
    enabled: computed(enabled),
    placeholderData: keepPreviousData,
  })
  const meter = computed(() => query.data.value ?? undefined)
  return {
    meter,
    summary: computed(() => summaryOfMonth(meter.value)),
    mismatch: computed(() => mismatchOf(meter.value, currency())),
    own: computed(() => meter.value?.operation_formula ?? ''),
    inForce: computed(() => meter.value?.formula_text ?? ''),
  }
}
