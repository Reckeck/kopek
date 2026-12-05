<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'

import { numberFormat } from '@/shared/lib/format'

import type { BurnChart } from '../../lib/burn-chart'
import { PACE_CHART, paceGeometry } from '../../lib/pace-chart'

/**
 * The month's burn-down in the hero: what is left of the everyday pool after each lived day (solid, washed), the even
 * plan to zero (grey, dashed), the forecast from today (red, dashed) and today as a dot. The pace screen's geometry,
 * cropped over the plot (no readout here).
 */
const props = defineProps<{ chart: BurnChart }>()
const TOP_CROP = 44
const HEIGHT = PACE_CHART.height - TOP_CROP

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const wash = useId()
const geometry = computed(() => paceGeometry(props.chart.days, props.chart.pool, Math.round(width.value) || PACE_CHART.width))
const today = computed(() => geometry.value.points[geometry.value.today])
const tick = (value: number) => (value === 0 ? '0' : numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value))
</script>

<template>
  <div ref="box" class="min-w-0" :style="{ height: `${HEIGHT}px` }" data-burn-chart>
    <svg :width="geometry.width" :height="HEIGHT" :viewBox="`0 ${TOP_CROP} ${geometry.width} ${HEIGHT}`" class="block text-chart-actual" aria-hidden="true">
      <defs>
        <linearGradient :id="wash" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="currentColor" stop-opacity="0.18" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g v-for="(mark, position) in geometry.ticks" :key="mark.value">
        <line
          :x1="PACE_CHART.left"
          :x2="geometry.width - PACE_CHART.right"
          :y1="mark.y"
          :y2="mark.y"
          :class="position === geometry.ticks.length - 1 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text x="0" :y="mark.y + 4" class="fill-tertiary text-2xs font-medium">{{ tick(mark.value) }}</text>
      </g>
      <path :d="geometry.area" :fill="`url(#${wash})`" />
      <path :d="geometry.plan" fill="none" class="stroke-strong" stroke-width="1.5" stroke-dasharray="4 4" />
      <path :d="geometry.forecast" fill="none" class="stroke-chart-over" stroke-width="2" stroke-dasharray="4 4" />
      <path :d="geometry.actual" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <template v-if="today">
        <circle :cx="today.x" :cy="today.y" r="7" class="fill-card" />
        <circle :cx="today.x" :cy="today.y" r="5" class="fill-foreground" />
      </template>
      <g v-for="mark in geometry.dates" :key="mark.index">
        <text :x="mark.x" :y="PACE_CHART.height - 3" :text-anchor="mark.last ? 'end' : 'middle'" class="fill-tertiary text-2xs font-medium">
          {{ mark.index + 1 }}
        </text>
      </g>
    </svg>
  </div>
</template>
