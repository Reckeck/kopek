<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { ChevronRight } from 'lucide-vue-next'

import { useChainActions } from '@/features/chain-attach'
import { chainTitle, chainView } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { openChainPick } from '@/shared/lib/chain-attach'
import { currencySymbol } from '@/shared/lib/format'
import { useAreas } from '@/shared/lib/areas'
import { txMeta } from '@/shared/lib/transactions'
import { openTxChain } from '@/shared/lib/tx-details'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'

/**
 * The operation's chain in its card (Q79). Outside one: «Добавить в цепочку…», which picks an existing chain or starts a
 * new one. Inside one: «Цепочка · Обмен ₽ → USDT ›» opens it, and «⋯» holds «Перенести в другую цепочку…» and
 * «Убрать из цепочки» (the row's right click has the same items).
 */
const props = defineProps<{ tx: Transaction }>()

const { t } = useI18n()
const flowId = computed(() => txMeta(props.tx).flow_id ?? null)
const flows = useQuery({
  queryKey: ['transactions', 'flows', 'all'],
  queryFn: () => call<FlowSummary[]>('list_flows', {}),
  enabled: computed(() => flowId.value !== null),
  placeholderData: keepPreviousData,
})
const title = computed(() => {
  const flow = flows.data.value?.find((entry) => entry.flow_id === flowId.value)
  return flow ? chainTitle(chainView(flow), t, currencySymbol) : null
})
const chainActions = useChainActions()
/** Starting a chain is the advanced level's; an operation already in one keeps its row (D2). */
const areas = useAreas()
const drawn = computed(() => Boolean(flowId.value) || areas.on.value.advanced)
const actions = computed(() => chainActions(props.tx).filter((action) => action.id !== 'chain-open'))
/** One row, one button: inside a chain it opens the chain, outside it picks one. */
const label = computed(() => {
  if (!flowId.value) return t('chainAttach.add')
  return title.value ? `${t('chainAttach.inChain')} · ${title.value}` : t('chainAttach.inChain')
})
function go() {
  if (flowId.value) openTxChain(props.tx, flowId.value)
  else openChainPick([props.tx], { reveal: true })
}
const ROW = '-mx-2 h-auto min-h-5 min-w-0 flex-1 justify-between gap-3 px-2 py-0 font-medium'
</script>

<template>
  <div v-if="drawn" class="flex min-h-10 items-center gap-2" data-tx-card-chain data-tour="tx-card-chain">
    <Button variant="ghost" size="block" :class="ROW" :data-tx-card-chain-open="flowId ? '' : undefined" :data-tx-card-chain-add="flowId ? undefined : ''" @click="go">
      <span class="truncate">{{ label }}</span>
      <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
    </Button>
    <ActionMenu v-if="flowId" :actions="actions" :label="t('chainAttach.more')" :sheet="{ title: title ?? t('chainAttach.inChain') }" />
  </div>
</template>
