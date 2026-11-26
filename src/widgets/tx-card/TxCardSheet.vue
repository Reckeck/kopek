<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Dialog } from '@/shared/ui/dialog'

import TxCardView from './ui/TxCardView.vue'

/**
 * The operation card over any list (board 438138): a bottom sheet on a phone, the mockup's
 * 520 px sheet on a desktop. The Operations list draws it beside its rows instead (`TxCardPanel`).
 */
const props = defineProps<{ txId: string | null }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
/** The closing sheet keeps its operation on screen while it slides away. */
const shownId = ref(props.txId)
watch(
  () => props.txId,
  (id) => {
    if (id) shownId.value = id
  },
)
</script>

<template>
  <Dialog v-model:open="open" overlay="tx-card" size="sheet" plain :title="t('opCard.title')">
    <div :data-entity-card="shownId ? `tx:${shownId}` : undefined" data-tour="tx-card">
      <TxCardView :tx-id="shownId" @close="open = false" />
    </div>
  </Dialog>
</template>
