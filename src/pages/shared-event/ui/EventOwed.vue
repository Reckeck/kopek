<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Skeleton } from '@/shared/ui/skeleton'

import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Вам должны» of the event (boards 851216, 852491: radius 24, padding 20, label 14, figure 28): what is left for me
 * after netting, and how many payments close it instead of one per purchase. Green when I am owed, red when I owe.
 * The desktop's purchases board drops «— долги сведены» (`short`).
 */
const props = defineProps<{ data: SharedEventData; short?: boolean }>()
const { t } = useI18n()

const side = computed(() => (props.data.mine.value > 0 ? 'owesMe' : props.data.mine.value < 0 ? 'iOwe' : 'settled'))
const TINT = { owesMe: 'bg-success-soft', iOwe: 'bg-destructive-soft', settled: 'bg-muted' } as const
const count = computed(() => props.data.transfers.value.length)
const line = computed(() => {
  const instead = t('eventScreen.transfersInstead', { count: count.value, naive: Math.max(props.data.naive.value, count.value) }, count.value)
  return props.short ? instead : `${instead} ${t('eventScreen.netted')}`
})
</script>

<template>
  <section class="grid min-w-0 gap-0.5 rounded-xl p-5" :class="TINT[side]" data-tour="event-owed" data-event-owed>
    <p class="truncate text-sm text-muted-foreground">{{ t(`eventScreen.owed.${side}`) }}</p>
    <p class="figure truncate">
      <Skeleton v-if="!props.data.view.value" class="my-1 h-6.5 w-28" />
      <Money v-else :amount="Math.abs(props.data.mine.value)" :currency="props.data.currency.value" :decimals="0" />
    </p>
    <p class="truncate text-sm text-muted-foreground">
      <template v-if="count">
        {{ line }}
      </template>
      <template v-else>{{ t('eventScreen.nothingToMove') }}</template>
    </p>
  </section>
</template>
