<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

import { stepTxDetails, txDetailsList, txNeighbours } from '@/shared/lib/tx-details'
import { Button } from '@/shared/ui/button'

import { stepKey } from '../lib/tx-step'

/**
 * ‹ 3 из 12 › in the card's head (budget rework, W1b): the previous and the next operation of the list the card was
 * opened from, in the card's place. ← and → do the same on a keyboard while nothing else wants the key. Not drawn
 * for an operation opened outside a list (a link, a notification) or alone in it.
 */
const props = defineProps<{ txId: string | null; modal?: boolean }>()
const { t } = useI18n()

const around = computed(() => txNeighbours(txDetailsList.value, props.txId))

function step(to: 'previous' | 'next') {
  const tx = around.value?.[to]
  if (tx) stepTxDetails(tx)
}

useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  const to = around.value ? stepKey(event, props.modal ?? false) : null
  if (!to) return
  event.preventDefault()
  step(to)
})
</script>

<template>
  <div v-if="around" class="flex shrink-0 items-center" data-tx-card-step data-tour="tx-card-step">
    <Button
      variant="ghost"
      size="icon-lg"
      class="[&_svg]:size-5"
      :disabled="!around.previous"
      :aria-label="t('opCard.step.previous')"
      :title="t('opCard.step.previous')"
      data-tx-card-previous
      @click="step('previous')"
    >
      <ChevronLeft />
    </Button>
    <span class="min-w-10 px-1 text-center text-xs text-muted-foreground tabular-nums" data-tx-card-place>
      {{ t('opCard.step.place', { place: around.place, total: around.total }) }}
    </span>
    <Button
      variant="ghost"
      size="icon-lg"
      class="[&_svg]:size-5"
      :disabled="!around.next"
      :aria-label="t('opCard.step.next')"
      :title="t('opCard.step.next')"
      data-tx-card-next
      @click="step('next')"
    >
      <ChevronRight />
    </Button>
  </div>
</template>
