<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import { type FlowBand, flowLayout } from '../lib/event-summary'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Кто кому переводит» (boards 858899, 1014216): the payers as red bars on the left, the receivers as green bars on the
 * right, a soft green band per payment between them, the names and sums on the bars. Hand-drawn: the bands are an SVG
 * stretched to the width, the labels are text over it so they never stretch.
 */
const props = defineProps<{ data: SharedEventData }>()
const { t } = useI18n()

const rows = computed(() => props.data.transfers.value)
/** Board 858899: 182 px for three payments. */
const height = computed(() => Math.max(120, rows.value.length * 60))
const layout = computed(() => flowLayout(rows.value, height.value))
const BAR = 6
const path = (band: FlowBand) =>
  [
    `M 0 ${band.leftTop} C 50 ${band.leftTop}, 50 ${band.rightTop}, 100 ${band.rightTop}`,
    `L 100 ${band.rightBottom} C 50 ${band.rightBottom}, 50 ${band.leftBottom}, 0 ${band.leftBottom} Z`,
  ].join(' ')
</script>

<template>
  <Card flush class="grid gap-3 p-4" data-tour="event-flow" data-event-flow>
    <div>
      <h3 class="text-base font-medium">{{ t('eventScreen.summary.flow') }}</h3>
      <p class="text-xs text-muted-foreground">
        {{ rows.length ? t('eventScreen.summary.flowCount', { count: rows.length }, rows.length) : t('eventScreen.nothingToMove') }}
      </p>
    </div>
    <div v-if="rows.length" class="relative" :style="{ height: `${height}px` }">
      <svg
        class="absolute inset-y-0 h-full"
        :style="{ left: `${BAR}px`, width: `calc(100% - ${BAR * 2}px)` }"
        :viewBox="`0 0 100 ${height}`"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          v-for="band in layout.bands"
          :key="`${band.from}-${band.to}`"
          :d="path(band)"
          class="fill-success-soft stroke-card"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <div v-for="node in layout.left" :key="`l-${node.id}`" class="absolute left-0 w-1.5 rounded-sm bg-destructive" :style="{ top: `${node.y}px`, height: `${node.height}px` }" />
      <div v-for="node in layout.right" :key="`r-${node.id}`" class="absolute right-0 w-1.5 rounded-sm bg-success" :style="{ top: `${node.y}px`, height: `${node.height}px` }" />
      <div v-for="node in layout.left" :key="`lt-${node.id}`" class="absolute left-3.5 text-xs leading-4" :style="{ top: `${node.y + 4}px` }" :data-flow-from="node.id">
        <p class="font-medium">{{ props.data.nameOf(node.id) }}</p>
        <p class="text-muted-foreground"><Money :amount="node.amount" :currency="props.data.currency.value" :decimals="0" /></p>
      </div>
      <div v-for="node in layout.right" :key="`rt-${node.id}`" class="absolute right-3.5 text-right text-xs leading-4" :style="{ top: `${node.y + 4}px` }" :data-flow-to="node.id">
        <p class="font-medium">{{ props.data.nameOf(node.id) }}</p>
        <p class="text-muted-foreground"><Money :amount="node.amount" :currency="props.data.currency.value" :decimals="0" /></p>
      </div>
    </div>
  </Card>
</template>
