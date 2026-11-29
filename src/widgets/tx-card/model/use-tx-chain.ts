import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { chainTitle, chainView } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { currencySymbol } from '@/shared/lib/format'
import { txDetailsChain } from '@/shared/lib/tx-details'

/**
 * The chain the card of operation `txId` shows whole (`openTxChain` on that operation), its figures and its title
 * «Обмен ₽ → USDT»; none for a card of any other operation.
 */
export function useTxChain(txId: MaybeRefOrGetter<string | null>) {
  const { t } = useI18n()
  const flowId = computed(() => {
    const opened = txDetailsChain.value
    return opened && opened.txId === toValue(txId) ? opened.flowId : null
  })
  const flows = useQuery({
    queryKey: ['transactions', 'flows', 'all'],
    queryFn: () => call<FlowSummary[]>('list_flows', {}),
    enabled: computed(() => flowId.value !== null),
    placeholderData: keepPreviousData,
  })
  const flow = computed(() => flows.data.value?.find((entry) => entry.flow_id === flowId.value) ?? null)
  const view = computed(() => (flow.value ? chainView(flow.value) : null))
  const title = computed(() => (view.value ? chainTitle(view.value, t, currencySymbol) : null))
  return { flow, view, title }
}
