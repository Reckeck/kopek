<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatDayAbbr } from '@/shared/lib/date-range'
import { formatDayMonth, numberFormat } from '@/shared/lib/format'

import { PACE_CHART, paceDayAt, paceGeometry } from '../../lib/pace-chart'
import type { PaceView } from '../../model/use-pace-view'

/**
 * Chart/Budget burn-down (boards 475205, 996696): what is left of the month's pool after each lived day (solid,
 * washed), the plan spending it evenly to zero (grey, dashed), the forecast from today (dark, dashed), numbered
 * mandatory payments and the readout of a day: today at rest, the day under the pointer or finger otherwise.
 */
const props = defineProps<{ view: PaceView }>()
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const wash = useId()
const days = computed(() => props.view.chartDays.value)
const geometry = computed(() => {
  const budget = props.view.budget.value
  if (!days.value.length || budget === null) return null
  return paceGeometry(days.value, budget, Math.round(width.value) || PACE_CHART.width)
})
const markers = computed(() => {
  const chart = geometry.value
  if (!chart) return []
  return props.view.markers.value.flatMap((marker) => {
    const index = days.value.findIndex((day) => day.date === marker.date)
    const spot = chart.points[index]
    // Over the line, where the payment dropped it.
    return spot ? [{ index: marker.index, x: spot.x, y: (chart.points[index - 1] ?? spot).y }] : []
  })
})

/** «90 тыс», «0»; past a million the short form of the locale. */
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}

const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (!days.value.length || rect.width === 0) return
  hovered.value = paceDayAt(event.clientX - rect.left, days.value.length, rect.width)
}
const readout = computed(() => {
  const chart = geometry.value
  if (!chart) return null
  const index = hovered.value ?? chart.today
  const day = props.view.days.value[index]
  const spot = chart.points[index]
  if (!day || !spot || day.left === null) return null
  return { day, spot }
})
/** Centred over the day, kept inside the chart at the edges (the box is 143 px wide on the board). */
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  if (!chart || !spot) return 0
  return Math.min(chart.width - 72, Math.max(72, spot.x))
})
const lastDay = computed(() => props.view.monthEnd.value)
</script>

<template>
  <div ref="box" class="relative" :style="{ height: `${PACE_CHART.height}px` }" data-pace-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="PACE_CHART.height"
      :viewBox="`0 0 ${geometry.width} ${PACE_CHART.height}`"
      class="block touch-pan-y text-chart-actual"
      aria-hidden="true"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
    >
      <defs>
        <linearGradient :id="wash" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="currentColor" stop-opacity="0.18" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g v-for="(tick, position) in geometry.ticks" :key="tick.value">
        <line
          :x1="PACE_CHART.left"
          :x2="geometry.width - PACE_CHART.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="position === geometry.ticks.length - 1 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <path :d="geometry.area" :fill="`url(#${wash})`" />
      <path :d="geometry.plan" fill="none" class="stroke-strong" stroke-width="1.5" stroke-dasharray="4 4" />
      <path :d="geometry.forecast" fill="none" class="stroke-chart-actual" stroke-width="2" stroke-dasharray="4 4" />
      <path :d="geometry.actual" fill="none" class="stroke-chart-actual" stroke-width="2" stroke-linejoin="round" />
      <template v-if="readout">
        <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="56" :y2="readout.spot.y" class="stroke-strong" stroke-width="1" />
        <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="readout.spot.y" :y2="geometry.zero" class="stroke-strong" stroke-width="1" stroke-dasharray="2 3" />
      </template>
      <g v-for="marker in markers" :key="marker.index">
        <circle :cx="marker.x" :cy="marker.y" r="8.5" class="fill-card stroke-strong" stroke-width="1" />
        <text :x="marker.x" :y="marker.y + 4" text-anchor="middle" class="fill-foreground text-2xs font-medium">{{ marker.index }}</text>
      </g>
      <template v-if="readout">
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="7" class="fill-card" />
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="5" class="fill-foreground" />
      </template>
      <g v-for="tick in geometry.dates" :key="tick.index">
        <line :x1="tick.x" :x2="tick.x" :y1="geometry.zero" :y2="geometry.zero + 4" class="stroke-strong" stroke-width="1" />
        <text :x="tick.x" :y="PACE_CHART.height - 3" :text-anchor="tick.last ? 'end' : 'middle'" class="fill-tertiary text-2xs font-medium">
          {{ tick.last && lastDay ? formatDayAbbr(lastDay, locale) : tick.index + 1 }}
        </text>
      </g>
    </svg>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium. -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-pace-readout
    >
      <p class="opacity-70">
        {{ t(readout.day.forecast ? 'budgetPace.readoutForecast' : 'budgetPace.readoutLeft', { date: formatDayMonth(`${readout.day.date}T12:00:00`) }) }}
      </p>
      <p class="text-sm tabular-nums"><Money :amount="readout.day.left ?? 0" :currency="props.view.currency.value" :decimals="0" /></p>
      <p v-if="readout.day.perDayLeft !== null && lastDay" class="opacity-70">
        <i18n-t keypath="budgetPace.readoutPerDay" tag="span">
          <template #amount><Money :amount="readout.day.perDayLeft" :currency="props.view.currency.value" :decimals="0" /></template>
          <template #day>{{ Number(lastDay.slice(8)) }}</template>
          <template #date>{{ formatDayMonth(`${lastDay}T12:00:00`) }}</template>
        </i18n-t>
      </p>
    </div>
  </div>
</template>
