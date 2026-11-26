<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatDayMonthShort, numberFormat } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { CHART, dayAt, forecastGeometry } from '../lib/forecast-chart'
import type { HomeData } from '../model/use-home'
import HomeCardHeader from './HomeCardHeader.vue'

/** «Деньги на 30 дней» (board 459404): the everyday balance stepped by the plan, its low point called out. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const forecast = computed(() => props.home.forecast.value)
const geometry = computed(() => (forecast.value ? forecastGeometry(forecast.value) : null))
const currency = computed(() => props.home.summary.data.value?.currency)
const pending = computed(() => props.home.upcoming.isPending.value || props.home.tree.isPending.value)
const error = computed(() => props.home.upcoming.error.value ?? props.home.tree.error.value)
const compact = (value: number) => numberFormat({ notation: 'compact', maximumFractionDigits: 0 }).format(value)
/** The day under the pointer or finger; nothing at rest, so no readout hangs over the chart. */
const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (!forecast.value || box.width === 0) return
  hovered.value = dayAt(((event.clientX - box.left) / box.width) * CHART.width, forecast.value.points.length)
}
const readout = computed(() => {
  const index = hovered.value
  const point = index === null ? null : forecast.value?.points[index]
  const spot = index === null ? null : geometry.value?.points[index]
  if (!point || !spot || !forecast.value) return null
  const lowest = point.date === forecast.value.min.date
  const events = forecast.value.events.filter((event) => event.date === point.date)
  return { point, spot, lowest, events, recovery: lowest ? forecast.value.recovery : null }
})
/** Centred over the day, kept inside the card at the edges. */
const readoutStyle = computed(() => {
  const spot = readout.value?.spot
  if (!spot) return {}
  const left = Math.min(85, Math.max(15, (spot.x / CHART.width) * 100))
  return { left: `${left}%` }
})
</script>

<template>
  <Card flush class="overflow-hidden" data-home-card="forecast">
    <HomeCardHeader :title="t('homeScreen.forecast.title')" :link="t('homeScreen.links.plan')" :to="{ name: 'money-plan' }">
      <template v-if="forecast" #subtitle>
        {{ t('homeScreen.forecast.low', { date: formatDayMonth(forecast.min.date) }) }}
        <Money :amount="forecast.min.balance" :currency="currency" :decimals="0" />
      </template>
    </HomeCardHeader>
    <SectionState :loading="pending" :error="error" :rows="3" @retry="props.home.upcoming.refetch()">
      <div v-if="geometry && forecast" class="relative px-4 pb-4">
        <span id="home-forecast-label" class="sr-only">{{ t('homeScreen.forecast.title') }}</span>
        <svg
          :viewBox="`0 0 ${CHART.width} ${CHART.height}`"
          class="h-auto w-full touch-pan-y"
          aria-hidden="true"
          @pointermove="track"
          @pointerdown="track"
          @pointerleave="hovered = null"
        >
          <g v-for="tick in geometry.ticks" :key="tick.value">
            <line :x1="CHART.left" :x2="CHART.width - CHART.right" :y1="tick.y" :y2="tick.y" class="stroke-chart-grid" stroke-width="1" />
            <text :x="CHART.left - 8" :y="tick.y + 4" text-anchor="end" class="fill-muted-foreground text-2xs">{{ compact(tick.value) }}</text>
          </g>
          <path :d="geometry.path" fill="none" class="stroke-chart-actual" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round" />
          <g v-for="marker in geometry.markers" :key="marker.index">
            <circle :cx="marker.x" :cy="marker.y" r="9" class="fill-card stroke-chart-actual" stroke-width="1.5" />
            <text :x="marker.x" :y="marker.y + 4" text-anchor="middle" class="fill-foreground text-2xs font-medium">{{ marker.index }}</text>
          </g>
          <line
            v-if="readout"
            :x1="readout.spot.x"
            :x2="readout.spot.x"
            :y1="CHART.top"
            :y2="readout.spot.y"
            class="stroke-muted-foreground"
            stroke-width="1"
          />
          <circle :cx="geometry.low.x" :cy="geometry.low.y" r="6" class="fill-foreground" />
          <circle v-if="readout && !readout.lowest" :cx="readout.spot.x" :cy="readout.spot.y" r="4" class="fill-foreground" />
          <text
            v-for="(tickDate, position) in geometry.dates"
            :key="tickDate.date"
            :x="tickDate.x"
            :y="CHART.height - 6"
            :text-anchor="position === 0 ? 'start' : position === geometry.dates.length - 1 ? 'end' : 'middle'"
            class="fill-muted-foreground text-2xs"
          >
            {{ formatDayMonthShort(tickDate.date) }}
          </text>
        </svg>
        <div
          v-if="readout"
          class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-3 py-2 text-xs text-background shadow-md"
          :style="readoutStyle"
          data-home-forecast-readout
        >
          <p class="opacity-70">
            {{ readout.lowest ? t('homeScreen.forecast.lowDay', { date: formatDayMonth(readout.point.date) }) : formatDayMonth(readout.point.date) }}
          </p>
          <p class="text-base font-semibold tabular-nums"><Money :amount="readout.point.balance" :currency="currency" :decimals="0" /></p>
          <p v-for="event in readout.events" :key="event.index" class="opacity-70">{{ event.index }} · {{ event.title }}</p>
          <p v-if="readout.recovery" class="opacity-70">
            {{ t('homeScreen.forecast.recovery', { title: readout.recovery.title, date: formatDayMonth(readout.recovery.date) }) }}
          </p>
        </div>
      </div>
    </SectionState>
  </Card>
</template>
