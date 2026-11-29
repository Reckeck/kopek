<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { usePositionsValueHistory } from '@/entities/crypto-position'
import { Money } from '@/entities/currency'
import { formatDayMonth, formatDayMonthShort, numberFormat } from '@/shared/lib/format'

import { POSITIONS_CHART, positionsGeometry, positionsPointAt, positionsSeries } from '../lib/positions-chart'

/**
 * The value line of all positions over time, from `crypto_positions_value_history`, over a soft fill with «вложено»
 * as a dashed line. The readout and the crosshair show only while the pointer or a finger is on the chart (owner, 25.11).
 * Fewer than two points draw nothing, and the card keeps its height.
 */
const { t } = useI18n()
const HEIGHT = 150
const history = usePositionsValueHistory()
const series = computed(() => positionsSeries(history.data.value ?? []))

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const wash = useId()
const geometry = computed(() => positionsGeometry(series.value, Math.round(width.value) || POSITIONS_CHART.width, HEIGHT))

function tickLabel(value: number) {
  if (Math.abs(value) >= 1_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  return numberFormat({ maximumFractionDigits: 0 }).format(value)
}

const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (!series.value.length || rect.width === 0) return
  hovered.value = positionsPointAt(series.value, event.clientX - rect.left, rect.width)
}
const readout = computed(() => {
  const chart = geometry.value
  if (!chart || hovered.value === null) return null
  const point = series.value[hovered.value]
  const spot = chart.points[hovered.value]
  return point && spot ? { point, spot } : null
})
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  return chart && spot ? Math.min(chart.width - 66, Math.max(66, spot.x)) : 0
})
const dot = computed(() => readout.value?.spot ?? geometry.value?.points.at(-1) ?? null)
</script>

<template>
  <div v-if="history.isPending.value || geometry" ref="box" class="relative min-w-0 overflow-hidden" :style="{ height: `${HEIGHT}px` }" data-positions-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="HEIGHT"
      :viewBox="`0 0 ${geometry.width} ${HEIGHT}`"
      class="block touch-pan-y text-chart-crypto"
      role="img"
      :aria-label="t('cryptoTrack.chart.label')"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
    >
      <title>{{ t('cryptoTrack.chart.label') }}</title>
      <defs>
        <linearGradient :id="wash" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="currentColor" stop-opacity="0.16" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line :x1="POSITIONS_CHART.left" :x2="geometry.width - POSITIONS_CHART.right" :y1="tick.y" :y2="tick.y" class="stroke-chart-grid" stroke-width="1" />
        <text :x="POSITIONS_CHART.left - 8" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <path :d="geometry.area" :fill="`url(#${wash})`" />
      <path :d="geometry.invested" fill="none" class="stroke-chart-reference" stroke-width="1.5" stroke-dasharray="5 4" stroke-linejoin="round" data-positions-invested />
      <path :d="geometry.line" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <line v-if="readout" :x1="readout.spot.x" :x2="readout.spot.x" :y1="POSITIONS_CHART.top" :y2="geometry.axis" class="stroke-strong" stroke-width="1" stroke-dasharray="2 3" />
      <template v-if="dot">
        <circle :cx="dot.x" :cy="dot.y" r="6" class="fill-card" />
        <circle :cx="dot.x" :cy="dot.y" r="4" fill="currentColor" />
      </template>
      <g v-for="label in geometry.labels" :key="label.ts">
        <line :x1="label.x" :x2="label.x" :y1="geometry.axis" :y2="geometry.axis + 4" class="stroke-strong" stroke-width="1" />
        <text
          :x="label.x"
          :y="HEIGHT - 3"
          :text-anchor="label.x > geometry.width - 36 ? 'end' : 'middle'"
          class="fill-tertiary text-2xs font-medium"
        >
          {{ formatDayMonthShort(label.ts) }}
        </text>
      </g>
    </svg>
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-positions-readout
    >
      <p class="opacity-70">{{ formatDayMonth(readout.point.ts) }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.point.value" currency="USD" :decimals="0" /></p>
      <p class="opacity-70 tabular-nums">{{ t('cryptoTrack.result.invested') }} <Money :amount="readout.point.invested" currency="USD" :decimals="0" /></p>
    </div>
  </div>
</template>
