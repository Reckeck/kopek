<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatDayAbbr, formatDayMonthRange } from '@/shared/lib/date-range'
import { formatDayMonth, numberFormat } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { belowFloor } from '../lib/forecast'
import { CHART, dayAt, forecastGeometry } from '../lib/forecast-chart'
import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'

/**
 * «Деньги на 30 дней» (Card 1108633, Chart/Cash forecast 1108643): the everyday balance stepped by the
 * plan and worn down by the day's spending, a band of how far it may stray, the «не ниже» threshold,
 * numbered payments and the low point with its readout. Drawn at the card's own width, so the 11 px
 * labels stay 11 px on a phone.
 */
const props = defineProps<{ home: HomeData }>()
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const forecast = computed(() => props.home.forecast.value)
const floor = computed(() => props.home.floor.value)
const geometry = computed(() =>
  forecast.value ? forecastGeometry(forecast.value, Math.round(width.value) || CHART.width, floor.value) : null,
)
const under = computed(() => (forecast.value ? belowFloor(forecast.value, floor.value) : null))
const currency = computed(() => props.home.summary.data.value?.currency)
const pending = computed(() => props.home.upcoming.isPending.value || props.home.tree.isPending.value)
const error = computed(() => props.home.upcoming.error.value ?? props.home.tree.error.value)

/** «150 тыс», «0»; past a million the short form of the locale. */
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}
const dateLabel = (date: string, month: boolean) => (month ? formatDayAbbr(date, locale.value) : String(Number(date.slice(8))))

/** The day under the pointer or finger; at rest the low point, as on the board. */
const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (!forecast.value || rect.width === 0) return
  hovered.value = dayAt(event.clientX - rect.left, forecast.value.points.length, rect.width)
}
const readout = computed(() => {
  const data = forecast.value
  if (!data || !geometry.value) return null
  const index = hovered.value ?? data.points.findIndex((point) => point.date === data.min.date)
  const point = data.points[index]
  const spot = geometry.value.points[index]
  if (!point || !spot) return null
  const lowest = point.date === data.min.date
  const events = data.events.filter((event) => event.date === point.date)
  return { point, spot, lowest, events, recovery: lowest ? data.recovery : null }
})
/** Centred over the day, kept inside the chart at the edges (the box is 133 px wide on the board). */
const readoutLeft = computed(() => {
  const spot = readout.value?.spot
  const chart = geometry.value
  if (!spot || !chart) return 0
  return Math.min(chart.width - 70, Math.max(70, spot.x))
})
</script>

<template>
  <Card flush class="overflow-hidden" data-home-card="forecast">
    <HomeCardHeader :title="t('homeScreen.forecast.title')" :link="t('homeScreen.links.plan')" :to="{ name: 'money-plan' }">
      <template v-if="forecast" #subtitle>
        <i18n-t v-if="under && floor !== null" keypath="homeScreen.forecast.belowFloor" tag="span">
          <template #range>{{ formatDayMonthRange(under, locale) }}</template>
          <template #floor><Money :amount="floor" :currency="currency" :decimals="0" /></template>
        </i18n-t>
        <template v-else>
          {{ t('homeScreen.forecast.low', { date: formatDayMonth(forecast.min.date) }) }}
          <Money :amount="forecast.min.balance" :currency="currency" :decimals="0" />
        </template>
      </template>
    </HomeCardHeader>
    <SectionState :loading="pending" :error="error" :rows="3" @retry="props.home.upcoming.refetch()">
      <div ref="box" class="relative mx-4 mb-4">
        <svg
          v-if="geometry && forecast"
          :width="geometry.width"
          :height="CHART.height"
          :viewBox="`0 0 ${geometry.width} ${CHART.height}`"
          class="block touch-pan-y"
          aria-hidden="true"
          @pointermove="track"
          @pointerdown="track"
          @pointerleave="hovered = null"
        >
          <g v-for="(tick, position) in geometry.ticks" :key="tick.value">
            <line
              :x1="CHART.left"
              :x2="geometry.width - CHART.right"
              :y1="tick.y"
              :y2="tick.y"
              :class="position === geometry.ticks.length - 1 ? 'stroke-strong' : 'stroke-chart-grid'"
              stroke-width="1"
            />
            <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
          </g>
          <path :d="geometry.band" class="fill-strong" fill-opacity="0.25" />
          <line
            v-if="geometry.floor !== null"
            :x1="CHART.left"
            :x2="geometry.width - CHART.right"
            :y1="geometry.floor"
            :y2="geometry.floor"
            class="stroke-strong"
            stroke-width="1.5"
            stroke-dasharray="4 4"
          />
          <path :d="geometry.path" fill="none" class="stroke-chart-actual" stroke-width="2" stroke-dasharray="4 4" />
          <line v-if="readout && hovered !== null" :x1="readout.spot.x" :x2="readout.spot.x" :y1="56" :y2="readout.spot.y" class="stroke-strong" stroke-width="1" />
          <g v-for="marker in geometry.markers" :key="marker.index">
            <circle :cx="marker.x" :cy="marker.y" r="8.5" class="fill-card stroke-strong" stroke-width="1" />
            <text :x="marker.x" :y="marker.y + 4" text-anchor="middle" class="fill-foreground text-2xs font-medium">{{ marker.index }}</text>
          </g>
          <circle :cx="geometry.low.x" :cy="geometry.low.y" r="7" class="fill-card" />
          <circle :cx="geometry.low.x" :cy="geometry.low.y" r="5" class="fill-foreground" />
          <circle v-if="readout && !readout.lowest" :cx="readout.spot.x" :cy="readout.spot.y" r="4" class="fill-foreground" />
          <g v-for="(tick, position) in geometry.dates" :key="tick.date">
            <line :x1="tick.x" :x2="tick.x" :y1="CHART.height - 20" :y2="CHART.height - 16" class="stroke-strong" stroke-width="1" />
            <text
              :x="tick.x"
              :y="CHART.height - 3"
              :text-anchor="position === geometry.dates.length - 1 ? 'end' : 'middle'"
              class="fill-tertiary text-2xs font-medium"
            >
              {{ dateLabel(tick.date, tick.month) }}
            </text>
          </g>
        </svg>
        <!-- Reference label 1108679: «не ниже 20 000 ₽» on the card's fill, over the dashed line. -->
        <p
          v-if="geometry && geometry.floor !== null && floor !== null"
          class="pointer-events-none absolute rounded-sm bg-card px-1 text-2xs font-medium text-muted-foreground"
          :style="{ left: `${CHART.left + 2}px`, top: `${geometry.floor - 8}px` }"
        >
          <i18n-t keypath="homeScreen.forecast.floorLine" tag="span">
            <template #floor><Money :amount="floor" :currency="currency" :decimals="0" /></template>
          </i18n-t>
        </p>
        <!-- Chart/Tooltip 1108695: dark, radius 8, 11 / 14 / 11 Medium. -->
        <div
          v-if="readout && hovered !== null"
          class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
          :style="{ left: `${readoutLeft}px` }"
          data-home-forecast-readout
        >
          <p class="opacity-70">
            {{ readout.lowest ? t('homeScreen.forecast.lowDay', { date: formatDayMonth(readout.point.date) }) : formatDayMonth(readout.point.date) }}
          </p>
          <p class="text-sm tabular-nums"><Money :amount="readout.point.balance" :currency="currency" :decimals="0" /></p>
          <p v-for="event in readout.events" :key="event.index" class="opacity-70">{{ event.index }} · {{ event.title }}</p>
          <p v-if="readout.recovery" class="opacity-70">
            {{ t('homeScreen.forecast.recovery', { title: readout.recovery.title, day: Number(readout.recovery.date.slice(8)), date: formatDayMonth(readout.recovery.date) }) }}
          </p>
        </div>
      </div>
    </SectionState>
  </Card>
</template>
