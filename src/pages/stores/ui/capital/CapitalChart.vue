<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { type ChartSpan, spanEdgeLabel } from '@/shared/lib/chart-span'
import { formatDayMonth, formatMonthKey, numberFormat } from '@/shared/lib/format'
import { currentMonth } from '@/shared/lib/period'
import { useSpanDrag } from '@/shared/lib/use-span-drag'
import { ChartSpanShade } from '@/shared/ui/chart-span'

import { CAPITAL_CHART, type CapitalMonth, capitalGeometry, capitalMonthAt } from '../../lib/capital-chart'
import type { CapitalMark } from '../../lib/capital-marks'

/**
 * Chart/Net worth (boards 441287, 441799): the capital month by month as a dark line over a soft fill, the same
 * months a year earlier dashed, the numbered notes on the line and the last month's point. While the pointer or a
 * finger is on the chart, the crosshair and the readout of that month: its date, sum and change over the month. A drag
 * across it picks a span of months (`span`), shaded with its edge months.
 */
const props = defineProps<{ months: CapitalMonth[]; marks: CapitalMark[]; currency?: string; height: number }>()
const span = defineModel<ChartSpan | null>('span', { default: null })
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const wash = useId()
const geometry = computed(() => capitalGeometry(props.months, Math.round(width.value) || CAPITAL_CHART.width, props.height))

/** «4,4 млн», «850 тыс». */
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat({ maximumFractionDigits: 1 }).format(value / 1_000) })
  return numberFormat().format(value)
}
/** «май», «ноя». */
function monthLabel(month: string) {
  return locale.value.startsWith('ru')
    ? formatMonthKey(month, { month: 'long' }, locale.value).slice(0, 3)
    : formatMonthKey(month, { month: 'short' }, locale.value).replace(/\.$/, '')
}

const notes = computed(() => {
  const chart = geometry.value
  if (!chart) return []
  return props.marks.flatMap((mark, position) => {
    const index = props.months.findIndex((month) => month.month === mark.month)
    const spot = chart.points[index]
    return spot ? [{ number: position + 1, x: spot.x, y: spot.y - 16 }] : []
  })
})

const keys = computed(() => props.months.map((month) => month.month))
const drag = useSpanDrag({
  keys,
  indexAt: (offset, size) => capitalMonthAt(offset, props.months.length, size),
  xOf: (index) => geometry.value?.points[index]?.x,
  span,
})
const hovered = drag.hovered
const shade = computed(() => {
  const band = drag.band.value
  const chart = geometry.value
  if (!band || !chart) return null
  const label = (index: number) => spanEdgeLabel(keys.value[index] ?? '', locale.value)
  return { x1: band.x1, x2: band.x2, top: CAPITAL_CHART.top, bottom: chart.axis, width: chart.width, from: label(band.first), to: label(band.last) }
})
const readout = computed(() => {
  const chart = geometry.value
  if (!chart || hovered.value === null) return null
  const month = props.months[hovered.value]
  const spot = chart.points[hovered.value]
  if (!month || !spot) return null
  const before = props.months[hovered.value - 1]
  const today = month.month === currentMonth()
  const title = today ? formatDayMonth(new Date().toISOString()) : formatMonthKey(month.month, { month: 'long', year: 'numeric' }, locale.value)
  return { month, spot, title, change: before ? month.value - before.value : null }
})
/** Centred over the month, kept inside the chart at the edges. */
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  return chart && spot ? Math.min(chart.width - 66, Math.max(66, spot.x)) : 0
})
/** The point at rest is the last month's; under the pointer, the hovered one's. */
const dot = computed(() => readout.value?.spot ?? geometry.value?.points.at(-1) ?? null)
</script>

<template>
  <div ref="box" class="relative min-w-0 overflow-hidden" :style="{ height: `${props.height}px` }" data-capital-chart data-tour="chart-span">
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
          <stop offset="0" stop-color="currentColor" stop-opacity="0.16" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line :x1="CAPITAL_CHART.left" :x2="geometry.width - CAPITAL_CHART.right" :y1="tick.y" :y2="tick.y" class="stroke-chart-grid" stroke-width="1" />
        <text :x="CAPITAL_CHART.left - 8" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <path :d="geometry.area" :fill="`url(#${wash})`" />
      <ChartSpanShade v-if="shade" v-bind="shade" />
      <path v-if="geometry.yearAgo" :d="geometry.yearAgo" fill="none" class="stroke-chart-reference" stroke-width="1.5" stroke-dasharray="5 4" data-capital-year-ago />
      <path :d="geometry.line" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <g v-for="note in notes" :key="note.number" data-capital-note>
        <circle :cx="note.x" :cy="note.y" r="8" class="fill-card stroke-foreground" stroke-width="1" />
        <text :x="note.x" :y="note.y + 3.5" text-anchor="middle" class="fill-foreground text-2xs font-medium">{{ note.number }}</text>
      </g>
      <line v-if="readout" :x1="readout.spot.x" :x2="readout.spot.x" :y1="CAPITAL_CHART.top" :y2="geometry.axis" class="stroke-strong" stroke-width="1" stroke-dasharray="2 3" />
      <template v-if="dot">
        <circle :cx="dot.x" :cy="dot.y" r="6" class="fill-card" />
        <circle :cx="dot.x" :cy="dot.y" r="4" fill="currentColor" />
      </template>
      <g v-for="label in geometry.labels" :key="label.index">
        <line :x1="label.x" :x2="label.x" :y1="geometry.axis" :y2="geometry.axis + 4" class="stroke-strong" stroke-width="1" />
        <text :x="label.x" :y="props.height - 3" text-anchor="middle" class="fill-tertiary text-2xs font-medium">
          {{ monthLabel(props.months[label.index]?.month ?? '') }}
        </text>
      </g>
    </svg>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium; only while the chart is hovered or touched. -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-capital-readout
    >
      <p class="opacity-70">{{ readout.title }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.month.value" :currency="props.currency" :decimals="0" /></p>
      <p v-if="readout.change !== null" class="opacity-70 tabular-nums">
        <Money :amount="readout.change" :currency="props.currency" :decimals="0" signed />
        {{ t('capitalScreen.perMonth') }}
      </p>
    </div>
  </div>
</template>
