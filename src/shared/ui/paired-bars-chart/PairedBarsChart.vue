<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'

import { numberFormat } from '@/shared/lib/format'

import { PAIRED_BARS, pairedBarsGeometry } from './paired-bars-chart.geometry'
import type { PairedBarsChartProps } from './paired-bars-chart.types'

/**
 * Two bars a band (income green, spending dark) with an optional net line over them (accent): the 12-month cash flow.
 * Series colours are the `--chart-*` tokens; the numbers for a screen reader are in `alt`.
 */
const props = defineProps<PairedBarsChartProps>()
const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const geometry = computed(() => pairedBarsGeometry(props.items, Math.round(width.value) || 320))
const compact = numberFormat({ notation: 'compact', maximumFractionDigits: 1 })
const crowded = computed(() => geometry.value.bands.length > 6 && geometry.value.width < 480)
</script>

<template>
  <div ref="box" class="w-full" :style="{ height: `${PAIRED_BARS.height}px` }" data-paired-bars-chart>
    <svg
      :width="geometry.width"
      :height="PAIRED_BARS.height"
      :viewBox="`0 0 ${geometry.width} ${PAIRED_BARS.height}`"
      class="block"
      role="img"
      :aria-label="props.alt"
    >
      <title>{{ props.alt }}</title>
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line
          :x1="PAIRED_BARS.left"
          :x2="geometry.width - PAIRED_BARS.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="tick.value === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text :x="PAIRED_BARS.left - 6" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">
          {{ compact.format(tick.value) }}
        </text>
      </g>
      <g v-for="(band, index) in geometry.bands" :key="band.label">
        <rect v-bind="band.first" rx="2" class="fill-chart-income" />
        <rect v-bind="band.second" rx="2" class="fill-chart-actual" />
        <text
          v-if="!crowded || index % 2 === 0"
          :x="band.center"
          :y="PAIRED_BARS.height - 7"
          text-anchor="middle"
          class="fill-tertiary text-2xs font-medium"
        >
          {{ band.label }}
        </text>
      </g>
      <path v-if="geometry.netPath" :d="geometry.netPath" fill="none" class="stroke-chart-accent" stroke-width="2" stroke-linejoin="round" />
      <circle
        v-for="band in geometry.bands.filter((entry) => entry.net)"
        :key="band.label"
        :cx="band.net?.x"
        :cy="band.net?.y"
        r="2.5"
        class="fill-chart-accent"
      />
    </svg>
  </div>
</template>
