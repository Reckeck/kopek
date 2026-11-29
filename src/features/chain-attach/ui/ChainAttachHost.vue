<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { type ChainAttachRequest, chainAttachRequest } from '@/shared/lib/chain-attach'

import { useChainChange } from '../model/use-chain-change'
import ChainPickDialog from './ChainPickDialog.vue'
import TxPickDialog from './TxPickDialog.vue'

/**
 * The shell's chain pickers (Q79): any menu, card or bar asks through `openChainPick` / `openChainAdd`. The chain
 * picker's «Новая цепочка с …» hands over to the operation picker with the same operations as its base.
 */
const shown = ref<ChainAttachRequest | null>(null)
watch(chainAttachRequest, (request) => {
  if (request) shown.value = request
})
const chainOpen = computed({
  get: () => chainAttachRequest.value?.mode === 'chain',
  set: (value) => {
    if (!value) chainAttachRequest.value = null
  },
})
const opsOpen = computed({
  get: () => chainAttachRequest.value?.mode === 'ops',
  set: (value) => {
    if (!value) chainAttachRequest.value = null
  },
})
const close = () => (chainAttachRequest.value = null)
const { join, joinChain } = useChainChange()

/** What the open picker acts on; the closing one keeps its content while it slides away. */
const chainTxs = computed(() => (shown.value?.mode === 'chain' ? shown.value.txs : []))
const opsFlow = computed(() => (shown.value?.mode === 'ops' ? shown.value.flow : null))
const opsBase = computed(() => (shown.value?.mode === 'ops' ? shown.value.base : []))

function done(request: ChainAttachRequest | null) {
  return () => {
    close()
    request?.done?.()
  }
}

function pickChain(flowId: string) {
  const request = shown.value
  joinChain({ txs: chainTxs.value, flowId, reveal: request?.reveal }, { onSuccess: done(request) })
}

function freshChain() {
  const request = shown.value
  chainAttachRequest.value = { mode: 'ops', flow: null, base: chainTxs.value, reveal: request?.reveal, done: request?.done }
}

function pickOps(txs: Transaction[]) {
  const request = shown.value
  const flowId = opsFlow.value?.flow_id ?? null
  joinChain({ txs: [...opsBase.value, ...txs], flowId, reveal: request?.reveal }, { onSuccess: done(request) })
}
</script>

<template>
  <ChainPickDialog v-model:open="chainOpen" :txs="chainTxs" :pending="join.isPending.value" @pick="pickChain" @fresh="freshChain" />
  <TxPickDialog v-model:open="opsOpen" :flow="opsFlow" :base="opsBase" :pending="join.isPending.value" @pick="pickOps" />
</template>
