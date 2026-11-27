import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { chainView } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { currencySymbol } from '@/shared/lib/format'
import { txDetailsChain } from '@/shared/lib/tx-details'

/** The chain the card shows whole (`openTxChain`), its figures and its title «Обмен ₽ → USDT». */
export function useTxChain() {
  const { t } = useI18n()
  const flows = useQuery({
    queryKey: ['transactions', 'flows', 'all'],
    queryFn: () => call<FlowSummary[]>('list_flows', {}),
    enabled: computed(() => txDetailsChain.value !== null),
    placeholderData: keepPreviousData,
  })
  const flow = computed(() => flows.data.value?.find((entry) => entry.flow_id === txDetailsChain.value) ?? null)
  const view = computed(() => (flow.value ? chainView(flow.value) : null))
  const title = computed(() => {
    const value = view.value
    if (!value) return null
    return t('chain.title', {
      gave: value.gave ? currencySymbol(value.gave.symbol) : '?',
      got: value.got ? currencySymbol(value.got.symbol) : '?',
    })
  })
  return { flow, view, title }
}
