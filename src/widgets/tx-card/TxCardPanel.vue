<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { DetailPanel, DetailPanelScroll } from '@/shared/ui/detail-panel'

import { useTxChain } from './model/use-tx-chain'
import TxCardStep from './ui/TxCardStep.vue'
import TxCardView from './ui/TxCardView.vue'
import TxChainView from './ui/TxChainView.vue'

/**
 * The operation card as a column beside the Operations list on a wide window (board 438825): no
 * scrim, the list stays usable; «×» closes it like `Back` does. The shared sticky panel shell (Q32): under the top bar,
 * the scroller's height, its own scroll.
 */
const props = defineProps<{ txId: string }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
/** Opened as a chain (boards 371443, 372261): the chain's title and the chain whole. */
const chain = useTxChain(() => props.txId)
</script>

<template>
  <DetailPanel
    bare
    :content-key="props.txId"
    :data-entity-card="`tx:${props.txId}`"
    data-overlay="tx-card"
    data-tour="tx-card"
    :aria-label="t('opCard.title')"
  >
    <DetailPanelScroll>
      <div class="flex flex-col gap-4 p-6">
        <div class="flex items-center justify-between gap-3">
          <h2 class="heading-section min-w-0 flex-1 truncate">{{ chain.title.value ?? t('opCard.title') }}</h2>
          <TxCardStep v-if="!chain.flow.value" :tx-id="props.txId" />
          <Button variant="ghost" size="icon-lg" class="-mr-2 shrink-0 [&_svg]:size-5" :aria-label="t('actions.close')" data-tx-card-close @click="emit('close')">
            <X />
          </Button>
        </div>
        <TxChainView v-if="chain.flow.value && chain.view.value" :flow="chain.flow.value" :view="chain.view.value" @close="emit('close')" />
        <TxCardView v-else :tx-id="props.txId" @close="emit('close')" />
      </div>
    </DetailPanelScroll>
  </DetailPanel>
</template>
