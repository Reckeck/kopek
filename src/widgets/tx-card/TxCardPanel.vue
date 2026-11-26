<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import TxCardView from './ui/TxCardView.vue'

/**
 * The operation card as a column beside the Operations list on a wide window (board 438825): no
 * scrim, the list stays usable; «×» closes it like `Back` does.
 */
const props = defineProps<{ txId: string }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
</script>

<template>
  <section
    class="flex flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-card p-6 text-card-foreground scrollbar-stable"
    :data-entity-card="`tx:${props.txId}`"
    data-overlay="tx-card"
    data-tour="tx-card"
    :aria-label="t('opCard.title')"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="heading-section truncate">{{ t('opCard.title') }}</h2>
      <Button variant="ghost" size="icon-lg" class="-mr-2 shrink-0 [&_svg]:size-5" :aria-label="t('actions.close')" data-tx-card-close @click="emit('close')">
        <X />
      </Button>
    </div>
    <TxCardView :tx-id="props.txId" @close="emit('close')" />
  </section>
</template>
