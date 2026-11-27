<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatDayMonthShort, formatMonthKey, formatPct, numberFormat } from '@/shared/lib/format'

import { ASSET_CHART, type AssetPoint, assetGeometry, assetPointAt } from '../lib/asset-chart'
import type { TradeMark } from '../lib/asset-view'

/**
 * Chart/Asset value (boards 383072, 1017793): the value line over a soft fill, «вложено …» as a dashed line with its
 * label, the numbered buys and sells on the line and today's point. While the pointer or a finger is on the chart, the
 * crosshair and the readout of that day: its date, the value and the result against what went in.
 */
const props = defineProps<{ points: AssetPoint[]; marks: TradeMark[]; invested: number | null; currency?: string; height: number }>()
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const wash = useId()
const geometry = computed(() => assetGeometry(props.points, Math.round(width.value) || ASSET_CHART.width, props.height, props.invested))

/** «200 тыс», «1,2 млн». */
function tickLabel(value: number) {
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat({ maximumFractionDigits: 1 }).format(value / 1_000) })
  return numberFormat({ maximumFractionDigits: 0 }).format(value)
}
/** «мар» under a month's first day; «5 ноя» on the weekly marks of «1М». */
function dateLabel(index: number) {
  const ts = props.points[index]?.ts ?? ''
  if (props.points.length <= 31) return formatDayMonthShort(ts)
  return locale.value.startsWith('ru')
    ? formatMonthKey(ts, { month: 'long' }, locale.value).slice(0, 3)
    : formatMonthKey(ts, { month: 'short' }, locale.value).replace(/\.$/, '')
}

const notes = computed(() => {
  const chart = geometry.value
  if (!chart) return []
  return props.marks.flatMap((mark, position) => {
    const spot = chart.points[mark.index]
    return spot ? [{ number: position + 1, x: spot.x, y: spot.y }] : []
  })
})

const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (!props.points.length || rect.width === 0) return
  hovered.value = assetPointAt(event.clientX - rect.left, props.points.length, rect.width)
}
const readout = computed(() => {
  const chart = geometry.value
  if (!chart || hovered.value === null) return null
  const point = props.points[hovered.value]
  const spot = chart.points[hovered.value]
  if (!point || !spot) return null
  const against = props.invested ?? props.points[0]?.value ?? null
  const result = against === null ? null : point.value - against
  return { point, spot, result, pct: result !== null && against ? (result / against) * 100 : null }
})
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  return chart && spot ? Math.min(chart.width - 66, Math.max(66, spot.x)) : 0
})
const dot = computed(() => readout.value?.spot ?? geometry.value?.points.at(-1) ?? null)
</script>

<template>
  <div ref="box" class="relative min-w-0 overflow-hidden" :style="{ height: `${props.height}px` }" data-asset-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="props.height"
      :viewBox="`0 0 ${geometry.width} ${props.height}`"
      class="block touch-pan-y text-chart-crypto"
      aria-hidden="true"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
    >
      <defs>
        <linearGradient :id="wash" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="currentColor" stop-opacity="0.16" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line :x1="ASSET_CHART.left" :x2="geometry.width - ASSET_CHART.right" :y1="tick.y" :y2="tick.y" class="stroke-chart-grid" stroke-width="1" />
        <text :x="ASSET_CHART.left - 8" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <path :d="geometry.area" :fill="`url(#${wash})`" />
      <g v-if="geometry.reference !== null && props.invested !== null" data-asset-invested>
        <line
          :x1="ASSET_CHART.left"
          :x2="geometry.width - ASSET_CHART.right"
          :y1="geometry.reference"
          :y2="geometry.reference"
          class="stroke-chart-reference"
          stroke-width="1.5"
          stroke-dasharray="5 4"
        />
      </g>
      <path :d="geometry.line" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <g v-for="note in notes" :key="note.number" data-asset-mark>
        <circle :cx="note.x" :cy="note.y" r="8" class="fill-card stroke-foreground" stroke-width="1" />
        <text :x="note.x" :y="note.y + 3.5" text-anchor="middle" class="fill-foreground text-2xs font-medium">{{ note.number }}</text>
      </g>
      <line v-if="readout" :x1="readout.spot.x" :x2="readout.spot.x" :y1="ASSET_CHART.top" :y2="geometry.axis" class="stroke-strong" stroke-width="1" stroke-dasharray="2 3" />
      <template v-if="dot">
        <circle :cx="dot.x" :cy="dot.y" r="6" class="fill-card" />
        <circle :cx="dot.x" :cy="dot.y" r="4" fill="currentColor" />
      </template>
      <g v-for="label in geometry.labels" :key="label.index">
        <line :x1="label.x" :x2="label.x" :y1="geometry.axis" :y2="geometry.axis + 4" class="stroke-strong" stroke-width="1" />
        <text :x="label.x" :y="props.height - 3" text-anchor="middle" class="fill-tertiary text-2xs font-medium">{{ dateLabel(label.index) }}</text>
      </g>
    </svg>
    <!-- Reference label: «вложено 147 800 ₽» over the dashed line, on the chart's paper. -->
    <p
      v-if="geometry && geometry.reference !== null && props.invested !== null"
      class="pointer-events-none absolute rounded-sm bg-card px-1 text-2xs font-medium whitespace-nowrap text-muted-foreground tabular-nums"
      :style="{ left: `${ASSET_CHART.left + 4}px`, top: `${geometry.reference - 8}px` }"
      data-asset-invested-label
    >
      {{ t('assetScreen.invested') }} <Money :amount="props.invested" :currency="props.currency" :decimals="0" />
    </p>
    <!-- Chart/Tooltip: only while the chart is hovered or touched (owner, 25.11). -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-asset-readout
    >
      <p class="opacity-70">{{ formatDayMonth(readout.point.ts) }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.point.value" :currency="props.currency" :decimals="0" /></p>
      <p v-if="readout.result !== null" class="opacity-70 tabular-nums">
        <Money :amount="readout.result" :currency="props.currency" :decimals="0" signed />
        <template v-if="readout.pct !== null"> · {{ formatPct(readout.pct, { signed: true, decimals: 1 }) }}</template>
      </p>
    </div>
  </div>
</template>
