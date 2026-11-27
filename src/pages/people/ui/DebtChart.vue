<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { type ChartSpan, spanEdgeLabel } from '@/shared/lib/chart-span'
import { formatDayAbbr } from '@/shared/lib/date-range'
import { formatDayMonth, numberFormat } from '@/shared/lib/format'
import { useSpanDrag } from '@/shared/lib/use-span-drag'
import { ChartSpanShade } from '@/shared/ui/chart-span'

import { DEBT_CHART, debtDayAt, debtGeometry } from '../lib/debt-chart'
import type { ContactDebt } from '../model/use-contact-debt'

/**
 * Chart/Debt (boards 858478, 1013767): the debt this month as steps, numbered debt operations on it, and the readout
 * of a day (today at rest, the day under the pointer or finger otherwise). Green while they owe me, red while I owe.
 * A drag across the days up to today picks a span of them (`span`).
 */
const props = defineProps<{ debt: ContactDebt }>()
const span = defineModel<ChartSpan | null>('span', { default: null })
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const days = computed(() => props.debt.days.value)
const geometry = computed(() => debtGeometry(days.value, props.debt.markers.value, Math.round(width.value) || DEBT_CHART.width))
const lineClass = computed(() => (props.debt.net.value < 0 ? 'stroke-money-expense' : 'stroke-money-income'))
const dotClass = computed(() => (props.debt.net.value < 0 ? 'fill-money-expense' : 'fill-money-income'))

/** «12 тыс», «0»; past a million the short form of the locale. */
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}

const keys = computed(() => days.value.map((day) => day.date))
const drag = useSpanDrag({
  keys,
  indexAt: (offset, size) => (geometry.value ? debtDayAt(offset, days.value.length, geometry.value.today, size) : null),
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
  const index = hovered.value ?? chart.today
  const day = days.value[index]
  const spot = chart.points[index]
  return day && spot && day.balance !== null ? { day, spot, balance: day.balance } : null
})
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  return chart && spot ? Math.min(chart.width - 76, Math.max(76, spot.x)) : 0
})
const lastDay = computed(() => days.value.at(-1)?.date ?? null)
const name = computed(() => props.debt.contact.value?.name ?? '')
</script>

<template>
  <div ref="box" class="relative" :style="{ height: `${DEBT_CHART.height}px` }" data-debt-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="DEBT_CHART.height"
      :viewBox="`0 0 ${geometry.width} ${DEBT_CHART.height}`"
      class="block touch-pan-y select-none"
      aria-hidden="true"
      v-on="drag.handlers"
    >
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line
          :x1="DEBT_CHART.left"
          :x2="geometry.width - DEBT_CHART.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="tick.value === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <template v-if="readout">
        <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="56" :y2="readout.spot.y" class="stroke-strong" stroke-width="1" />
        <line :x1="readout.spot.x" :x2="readout.spot.x" :y1="readout.spot.y" :y2="geometry.zero" class="stroke-strong" stroke-width="1" stroke-dasharray="2 3" />
      </template>
      <ChartSpanShade v-if="shade" v-bind="shade" />
      <path :d="geometry.line" fill="none" :class="lineClass" stroke-width="2" stroke-linejoin="round" />
      <g v-for="marker in geometry.markers" :key="marker.index">
        <circle :cx="marker.x" :cy="marker.y" r="8.5" class="fill-card stroke-strong" stroke-width="1" />
        <text :x="marker.x" :y="marker.y + 4" text-anchor="middle" class="fill-foreground text-2xs font-medium">{{ marker.index }}</text>
      </g>
      <template v-if="readout">
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="7" class="fill-card" />
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="5" :class="dotClass" />
      </template>
      <g v-for="tick in geometry.dates" :key="tick.index">
        <line :x1="tick.x" :x2="tick.x" :y1="geometry.zero" :y2="geometry.zero + 4" class="stroke-strong" stroke-width="1" />
        <text :x="tick.x" :y="DEBT_CHART.height - 3" :text-anchor="tick.last ? 'end' : 'middle'" class="fill-tertiary text-2xs font-medium">
          {{ tick.last && lastDay ? formatDayAbbr(lastDay, locale) : tick.index + 1 }}
        </text>
      </g>
    </svg>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium. -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-debt-readout
    >
      <p class="opacity-70">{{ t('peopleScreen.readout', { date: formatDayMonth(`${readout.day.date}T12:00:00`), name }) }}</p>
      <p class="text-sm tabular-nums"><Money :amount="Math.abs(readout.balance)" :currency="props.debt.currency.value" :decimals="0" /></p>
      <p class="opacity-70">{{ t(`peopleScreen.side.${readout.balance > 0 ? 'owesMe' : readout.balance < 0 ? 'iOwe' : 'settled'}`) }}</p>
    </div>
  </div>
</template>
