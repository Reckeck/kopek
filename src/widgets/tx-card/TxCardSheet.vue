<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Dialog } from '@/shared/ui/dialog'

import { useTxChain } from './model/use-tx-chain'
import TxCardStep from './ui/TxCardStep.vue'
import TxCardView from './ui/TxCardView.vue'
import TxChainView from './ui/TxChainView.vue'

/**
 * The operation card over any list (board 438138): a bottom sheet on a phone, the mockup's
 * 520 px sheet on a desktop. The Operations list draws it beside its rows instead (`TxCardPanel`).
 */
const props = defineProps<{ txId: string | null }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
/** Opened as a chain (boards 371443, 372261): the chain's title and the chain whole. */
/** The closing sheet keeps its operation on screen while it slides away. */
const shownId = ref(props.txId)
watch(
  () => props.txId,
  (id) => {
    if (id) shownId.value = id
  },
)
const chain = useTxChain(shownId)
</script>

<template>
  <Dialog v-model:open="open" overlay="tx-card" size="sheet" plain :title="chain.title.value ?? t('opCard.title')">
    <template #actions><TxCardStep v-if="open && !chain.flow.value" :tx-id="shownId" modal /></template>
    <div :data-entity-card="shownId ? `tx:${shownId}` : undefined" data-tour="tx-card">
      <TxChainView v-if="chain.flow.value && chain.view.value" :flow="chain.flow.value" :view="chain.view.value" @close="open = false" />
      <TxCardView v-else :tx-id="shownId" @close="open = false" />
    </div>
  </Dialog>
</template>
