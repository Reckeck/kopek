<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { type ChartSpan, spanEdgeLabel } from '@/shared/lib/chart-span'
import { formatDayAbbr } from '@/shared/lib/date-range'
import { formatDayMonth, numberFormat } from '@/shared/lib/format'
import { useSpanDrag } from '@/shared/lib/use-span-drag'
import { ChartSpanShade } from '@/shared/ui/chart-span'

import { CATEGORY_CHART, categoryDayAt, categoryGeometry } from '../../lib/category-chart'
import { lastDay } from '@/shared/lib/drill'
import type { CategoryView } from '../../model/use-category-view'

/**
 * Chart/Category burn-up (boards 475463, 476072): what the month spent up to each lived day (washed, red once over the
 * limit), the limit's dashed line with its label, the even pace from zero to the limit at the month's end, and the
 * readout of a day: today at rest, the day under the pointer or finger otherwise. A drag across the lived days picks a
 * span of them (`span`).
 */
const props = defineProps<{ view: CategoryView; height: number }>()
const span = defineModel<ChartSpan | null>('span', { default: null })
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const wash = useId()
const burn = computed(() => props.view.burn.value)
const geometry = computed(() =>
  burn.value.length
    ? categoryGeometry(
        burn.value.map((day) => day.spent),
        props.view.days,
        props.view.limit.value,
        Math.round(width.value) || 318,
        props.height,
      )
    : null,
)
const over = computed(() => props.view.over.value > 0)

/** «12 тыс», «0»; past a million the short form of the locale. */
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}

const keys = computed(() => burn.value.map((day) => day.date))
const drag = useSpanDrag({
  keys,
  indexAt: (offset, size) => categoryDayAt(offset, props.view.days, burn.value.length, size),
  xOf: (index) => geometry.value?.points[index]?.x,
  span,
})
const hovered = drag.hovered
const shade = computed(() => {
  const band = drag.band.value
  const chart = geometry.value
  if (!band || !chart) return null
  const label = (index: number) => spanEdgeLabel(keys.value[index] ?? '', locale.value)
  return { x1: band.x1, x2: band.x2, top: 40, bottom: chart.zero, width: chart.width, from: label(band.first), to: label(band.last) }
})
const readout = computed(() => {
  const chart = geometry.value
  if (!chart) return null
  const index = hovered.value ?? burn.value.length - 1
  const day = burn.value[index]
  const spot = chart.points[index]
  if (!day || !spot) return null
  const crossed = props.view.crossed.value
  return { day, spot, crossed: crossed && crossed.date <= day.date ? Number(crossed.date.slice(8)) : null }
})
/** Centred over the day, kept inside the chart at the edges (the box is 132 px wide on the board). */
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  if (!chart || !spot) return 0
  return Math.min(chart.width - 68, Math.max(68, spot.x))
})
const monthEnd = lastDay(props.view.month)
</script>

<template>
  <div ref="box" class="relative" :style="{ height: `${props.height}px` }" data-category-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="props.height"
      :viewBox="`0 0 ${geometry.width} ${props.height}`"
      class="block touch-pan-y select-none"
      :class="over ? 'text-chart-over' : 'text-chart-actual'"
      aria-hidden="true"
      v-on="drag.handlers"
    >
      <defs>
        <linearGradient :id="wash" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="currentColor" stop-opacity="0.18" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g v-for="(tick, position) in geometry.ticks" :key="tick.value">
        <line
          :x1="CATEGORY_CHART.left"
          :x2="geometry.width - CATEGORY_CHART.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="position === geometry.ticks.length - 1 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <line
        v-if="geometry.limit !== null"
        :x1="CATEGORY_CHART.left"
        :x2="geometry.width - CATEGORY_CHART.right"
        :y1="geometry.limit"
        :y2="geometry.limit"
        class="stroke-strong"
        stroke-width="1"
        stroke-dasharray="4 4"
      />
      <path :d="geometry.even" fill="none" class="stroke-strong" stroke-width="1.5" stroke-dasharray="4 4" />
      <path :d="geometry.area" :fill="`url(#${wash})`" />
      <ChartSpanShade v-if="shade" v-bind="shade" />
      <path :d="geometry.actual" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <template v-if="readout">
        <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="56" :y2="readout.spot.y" class="stroke-strong" stroke-width="1" />
        <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="readout.spot.y" :y2="geometry.zero" class="stroke-strong" stroke-width="1" stroke-dasharray="2 3" />
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="7" class="fill-card" />
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="5" fill="currentColor" />
      </template>
      <g v-for="tick in geometry.dates" :key="tick.index">
        <line :x1="tick.x" :x2="tick.x" :y1="geometry.zero" :y2="geometry.zero + 4" class="stroke-strong" stroke-width="1" />
        <text :x="tick.x" :y="props.height - 3" :text-anchor="tick.last ? 'end' : 'middle'" class="fill-tertiary text-2xs font-medium">
          {{ tick.last ? formatDayAbbr(monthEnd, locale) : tick.index + 1 }}
        </text>
      </g>
    </svg>
    <!-- Reference label: «лимит 8 000 ₽» on the card's fill, over the dashed line. -->
    <p
      v-if="geometry && geometry.limit !== null && props.view.limit.value !== null"
      class="pointer-events-none absolute rounded-sm bg-card px-1 text-2xs font-medium text-foreground"
      :style="{ left: `${CATEGORY_CHART.left - 2}px`, top: `${geometry.limit - 8}px` }"
      data-category-limit-label
    >
      {{ t('budgetCategory.limitLabel') }} <Money :amount="props.view.limit.value" :currency="props.view.spentCurrency.value" :decimals="0" />
    </p>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium. -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-category-readout
    >
      <p class="opacity-70">{{ formatDayMonth(`${readout.day.date}T12:00:00`) }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.day.spent" :currency="props.view.spentCurrency.value" :decimals="0" /></p>
      <p v-if="readout.crossed" class="opacity-70">{{ t('budgetCategory.crossed', { day: readout.crossed }) }}</p>
    </div>
  </div>
</template>
