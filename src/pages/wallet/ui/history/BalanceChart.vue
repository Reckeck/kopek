<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatDayAbbr } from '@/shared/lib/date-range'
import { formatDayMonth, numberFormat } from '@/shared/lib/format'

import { BALANCE_CHART, type BalanceDay, balanceDayAt, balanceGeometry } from '../../lib/balance-chart'

/**
 * Chart/Balance (boards 442549, 443248): the account's balance by day as a line over a soft fill, round ticks and
 * four dates; the readout names a day (the last one at rest, the day under the pointer or finger otherwise) with
 * its change against the day before. Drawn at the card's own width, so the 11 px labels stay 11 px.
 */
const props = defineProps<{ days: BalanceDay[]; currency?: string }>()
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const geometry = computed(() => balanceGeometry(props.days, Math.round(width.value) || BALANCE_CHART.width))

function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}
/** The first date and each new month by its short name, the days between by their number: «19 окт · 29 · 8 ноя · 18». */
function dateLabel(index: number, position: number) {
  const date = props.days[index]?.date ?? ''
  const previous = geometry.value?.dates[position - 1]
  const before = previous ? props.days[previous.index]?.date ?? '' : ''
  return !before || before.slice(0, 7) !== date.slice(0, 7) ? formatDayAbbr(date, locale.value) : String(Number(date.slice(8)))
}

const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (rect.width === 0) return
  hovered.value = balanceDayAt(event.clientX - rect.left, props.days.length, rect.width)
}
const readout = computed(() => {
  const chart = geometry.value
  if (!chart) return null
  const index = hovered.value ?? props.days.length - 1
  const day = props.days[index]
  const spot = chart.points[index]
  if (!day || !spot) return null
  const before = props.days[index - 1]
  return { day, spot, change: before ? day.value - before.value : null }
})
const readoutLeft = computed(() => {
  const chart = geometry.value
  const spot = readout.value?.spot
  return chart && spot ? Math.min(chart.width - 70, Math.max(70, spot.x)) : 0
})
</script>

<template>
  <div ref="box" class="relative min-w-0 overflow-hidden" :style="{ height: `${BALANCE_CHART.height}px` }" data-balance-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="BALANCE_CHART.height"
      :viewBox="`0 0 ${geometry.width} ${BALANCE_CHART.height}`"
      class="block touch-pan-y"
      aria-hidden="true"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
    >
      <defs>
        <linearGradient id="balance-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" class="[stop-color:var(--color-strong)]" stop-opacity="0.9" />
          <stop offset="1" class="[stop-color:var(--color-strong)]" stop-opacity="0.05" />
        </linearGradient>
      </defs>
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line
          :x1="BALANCE_CHART.left"
          :x2="geometry.width - BALANCE_CHART.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="tick.value === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <path :d="geometry.area" fill="url(#balance-fill)" />
      <path :d="geometry.line" fill="none" class="stroke-foreground" stroke-width="2" stroke-linejoin="round" />
      <template v-if="readout">
        <line
          :x1="readout.spot.x"
          :x2="readout.spot.x"
          :y1="readout.spot.y"
          :y2="geometry.zero"
          class="stroke-strong"
          stroke-width="1"
          stroke-dasharray="2 3"
        />
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="7" class="fill-card" />
        <circle :cx="readout.spot.x" :cy="readout.spot.y" r="5" class="fill-foreground" />
      </template>
      <g v-for="(tick, position) in geometry.dates" :key="tick.index">
        <line :x1="tick.x" :x2="tick.x" :y1="geometry.zero" :y2="geometry.zero + 4" class="stroke-strong" stroke-width="1" />
        <text
          :x="tick.x"
          :y="BALANCE_CHART.height - 4"
          :text-anchor="position === 0 ? 'start' : position === geometry.dates.length - 1 ? 'end' : 'middle'"
          class="fill-tertiary text-2xs font-medium"
        >
          {{ dateLabel(tick.index, position) }}
        </text>
      </g>
    </svg>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium. -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-balance-readout
    >
      <p class="opacity-70">{{ formatDayMonth(`${readout.day.date}T12:00:00`) }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.day.value" :currency="props.currency" :decimals="0" /></p>
      <p v-if="readout.change" class="opacity-70 tabular-nums">
        <Money :amount="readout.change" :currency="props.currency" :decimals="0" signed />
        {{ t('accountScreen.history.dayChange') }}
      </p>
    </div>
  </div>
</template>
