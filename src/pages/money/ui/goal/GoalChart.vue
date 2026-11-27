<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { type ChartSpan, spanEdgeLabel } from '@/shared/lib/chart-span'
import { formatMonthKey, formatPct, numberFormat } from '@/shared/lib/format'
import { useSpanDrag } from '@/shared/lib/use-span-drag'
import { ChartSpanShade } from '@/shared/ui/chart-span'

import { GOAL_CHART, goalGeometry, goalMonthAt } from '../../lib/goal-chart'
import { monthsBetween } from '../../lib/goal-view'
import type { GoalView } from '../../model/use-goal-view'

/**
 * Chart/Goal projection (boards 529326, 995440): the saved sum month by month up to now (washed), from today's point
 * the needed pace to the target at the deadline (dark dashes) and the current pace (light dashes), the target's dashed
 * line with its label; today's point at rest, and while the pointer or a finger is on the chart the readout of that month.
 * A drag across the saved months picks a span of them (`span`).
 */
const props = defineProps<{ view: GoalView; height: number }>()
const picked = defineModel<ChartSpan | null>('span', { default: null })
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const wash = useId()
const entry = computed(() => props.view.entry.value)
const series = computed(() => props.view.series.value)
const span = computed(() => (series.value[0] ? Math.max(1, monthsBetween(series.value[0].month, props.view.end.value)) : 1))
const geometry = computed(() =>
  entry.value
    ? goalGeometry({
        series: series.value,
        end: props.view.end.value,
        target: Number(entry.value.goal.target_amount),
        needed: entry.value.goal.deadline !== null,
        pace: props.view.forecast.value?.pace ?? 0,
        width: Math.round(width.value) || 318,
        height: props.height,
      })
    : null,
)

/** «50 тыс», «0»; past a million the short form of the locale. */
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}
/** «май», «ноя»; the end with its year: «июл 27». */
function monthLabel(month: string, last: boolean) {
  const name = locale.value.startsWith('ru')
    ? formatMonthKey(month, { month: 'long' }, locale.value).slice(0, 3)
    : formatMonthKey(month, { month: 'short' }, locale.value).replace(/\.$/, '')
  return last ? `${name} ${month.slice(2, 4)}` : name
}

const keys = computed(() => series.value.map((point) => point.month))
const drag = useSpanDrag({
  keys,
  indexAt: (offset, size) => goalMonthAt(offset, span.value, series.value.length, size),
  xOf: (index) => geometry.value?.points[index]?.x,
  span: picked,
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
  const current = entry.value
  if (!chart || !current) return null
  const index = hovered.value ?? series.value.length - 1
  const point = series.value[index]
  const spot = chart.points[index]
  if (!point || !spot) return null
  const target = Number(current.goal.target_amount)
  const pct = target > 0 ? formatPct((point.value / target) * 100, { decimals: 0 }) : null
  return { point, spot, pct, month: formatMonthKey(point.month, { month: 'long' }, locale.value).toLowerCase() }
})
/** Centred over the month, kept inside the chart at the edges (the box is 134 px wide on the board, wider with a need). */
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  if (!chart || !spot) return 0
  const half = props.view.forecast.value?.need ? 92 : 68
  return Math.min(chart.width - half, Math.max(half, spot.x))
})
</script>

<template>
  <div ref="box" class="relative" :style="{ height: `${props.height}px` }" data-goal-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="props.height"
      :viewBox="`0 0 ${geometry.width} ${props.height}`"
      class="block touch-pan-y text-chart-actual select-none"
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
          :x1="GOAL_CHART.left"
          :x2="geometry.width - GOAL_CHART.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="position === geometry.ticks.length - 1 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text :x="GOAL_CHART.left - 8" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <line
        :x1="GOAL_CHART.left"
        :x2="geometry.width - GOAL_CHART.right"
        :y1="geometry.goal"
        :y2="geometry.goal"
        class="stroke-strong"
        stroke-width="1"
        stroke-dasharray="4 4"
      />
      <path :d="geometry.current" fill="none" class="stroke-strong" stroke-width="1.5" stroke-dasharray="4 4" data-goal-pace />
      <path :d="geometry.needed" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4" data-goal-need />
      <path :d="geometry.area" :fill="`url(#${wash})`" />
      <ChartSpanShade v-if="shade" v-bind="shade" />
      <path :d="geometry.saved" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <template v-if="readout">
        <template v-if="hovered !== null">
          <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="56" :y2="readout.spot.y" class="stroke-strong" stroke-width="1" />
          <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="readout.spot.y" :y2="geometry.zero" class="stroke-strong" stroke-width="1" stroke-dasharray="2 3" />
        </template>
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="7" class="fill-card" />
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="5" fill="currentColor" />
      </template>
      <g v-for="tick in geometry.months" :key="tick.month">
        <line :x1="tick.x" :x2="tick.x" :y1="geometry.zero" :y2="geometry.zero + 4" class="stroke-strong" stroke-width="1" />
        <text
          :x="tick.x"
          :y="props.height - 3"
          :text-anchor="tick.last ? 'end' : tick.x <= GOAL_CHART.left ? 'start' : 'middle'"
          class="fill-tertiary text-2xs font-medium"
        >
          {{ monthLabel(tick.month, tick.last) }}
        </text>
      </g>
    </svg>
    <!-- Reference label: «цель 180 000 ₽» on the card's fill, over the dashed line. -->
    <p
      v-if="geometry && entry"
      class="pointer-events-none absolute rounded-sm bg-card px-1 text-2xs font-medium text-foreground"
      :style="{ left: `${GOAL_CHART.left + 2}px`, top: `${geometry.goal - 8}px` }"
      data-goal-target-label
    >
      {{ t('goalScreen.targetLabel') }} <Money :amount="entry.goal.target_amount" :currency="entry.goal.currency" :decimals="0" />
    </p>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium. -->
    <div
      v-if="readout && entry && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-goal-readout
    >
      <p class="opacity-70">{{ t('goalScreen.readout', { month: readout.month }) }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.point.value" :currency="entry.goal.currency" :decimals="0" /></p>
      <p class="opacity-70">
        {{ readout.pct }}
        <i18n-t v-if="props.view.forecast.value?.need" keypath="goalScreen.readoutNeed">
          <template #amount><Money :amount="props.view.forecast.value.need" :currency="entry.goal.currency" :decimals="0" /></template>
        </i18n-t>
      </p>
    </div>
  </div>
</template>
