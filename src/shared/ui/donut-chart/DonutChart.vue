<script setup lang="ts">
import { computed } from 'vue'

import { DONUT_TONES } from './donut-chart.constants'
import { DONUT, donutArcs } from './donut-chart.geometry'
import type { DonutChartProps } from './donut-chart.types'

/**
 * A ring of shares in the `--chart-*` colours with the figure in the middle (default slot). The colour of the n-th
 * slice is `DONUT_TONES[n]`, so a list beside it can wear the same swatches.
 */
const props = defineProps<DonutChartProps>()
const arcs = computed(() => donutArcs(props.slices))
const toneOf = (key: string) => {
  const index = props.slices.filter((slice) => slice.value > 0).findIndex((slice) => slice.key === key)
  return DONUT_TONES[index % DONUT_TONES.length].fill
}
</script>

<template>
  <div class="relative aspect-square w-full max-w-45" data-donut-chart>
    <svg :viewBox="`0 0 ${DONUT.size} ${DONUT.size}`" class="block size-full" role="img" :aria-label="props.alt">
      <title>{{ props.alt }}</title>
      <path v-for="arc in arcs" :key="arc.key" :d="arc.path" :class="toneOf(arc.key)" class="stroke-card" stroke-width="2" />
    </svg>
    <div class="pointer-events-none absolute inset-0 grid place-content-center text-center">
      <slot />
    </div>
  </div>
</template>
