<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatMonthKey, numberFormat } from '@/shared/lib/format'

import { DEBTS_CHART, debtsBarWidth, debtsGeometry, debtsMonthAt } from '../lib/debts-chart'
import type { PeopleDebtsData } from '../model/use-people-debts'

/**
 * Chart/Debts by month (boards 858694, 1013997): owed to me (green, up) and what I owe (red, down) at each month's
 * end, the balance as a line, and the readout of the last month at rest or the one under the pointer.
 */
const props = defineProps<{ debts: PeopleDebtsData }>()
const { t, locale } = useI18n()

/** «июн», «ноя» (board 858694): the first three letters in Russian, the short name elsewhere. */
const monthAbbr = (month: string) =>
  locale.value.startsWith('ru')
    ? formatMonthKey(month, { month: 'long' }).slice(0, 3)
    : formatMonthKey(month, { month: 'short' }).replace('.', '')

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const months = computed(() => props.debts.months.value)
const drawn = computed(() => Math.round(width.value) || DEBTS_CHART.width)
const geometry = computed(() => debtsGeometry(months.value, drawn.value))
const bar = computed(() => debtsBarWidth(months.value.length, drawn.value))
const currency = computed(() => props.debts.people.currency.value)

function tickLabel(value: number) {
  if (value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (Math.abs(value) >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}

const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (!months.value.length || rect.width === 0) return
  hovered.value = debtsMonthAt(event.clientX - rect.left, months.value.length, rect.width)
}
const readout = computed(() => {
  const chart = geometry.value
  const index = hovered.value ?? months.value.length - 1
  const month = months.value[index]
  const spot = chart?.bars[index]
  return month && spot ? { month, spot } : null
})
const readoutLeft = computed(() => {
  const spot = readout.value?.spot
  return spot ? Math.min(drawn.value - 80, Math.max(80, spot.x)) : 0
})
</script>

<template>
  <div ref="box" class="relative" :style="{ height: `${DEBTS_CHART.height}px` }" data-debts-chart>
    <svg
      v-if="geometry"
      :width="geometry.width"
      :height="DEBTS_CHART.height"
      :viewBox="`0 0 ${geometry.width} ${DEBTS_CHART.height}`"
      class="block touch-pan-y"
      aria-hidden="true"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
    >
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line
          :x1="DEBTS_CHART.left"
          :x2="geometry.width - DEBTS_CHART.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="tick.value === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <line v-if="readout && hovered !== null" :x1="readout.spot.x" :x2="readout.spot.x" :y1="56" :y2="readout.spot.dot.y" class="stroke-strong" stroke-width="1" />
      <g v-for="entry in geometry.bars" :key="entry.month">
        <rect :x="entry.x - bar - 1" :y="entry.up.y" :width="bar" :height="entry.up.height" rx="2" class="fill-chart-income" />
        <rect :x="entry.x + 1" :y="entry.down.y" :width="bar" :height="entry.down.height" rx="2" class="fill-chart-over" />
      </g>
      <path :d="geometry.line" fill="none" class="stroke-foreground" stroke-width="1.5" stroke-linejoin="round" />
      <circle v-for="entry in geometry.bars" :key="`dot-${entry.month}`" :cx="entry.dot.x" :cy="entry.dot.y" r="3" class="fill-foreground" />
      <template v-if="readout">
        <circle :cx="readout.spot.dot.x" :cy="readout.spot.dot.y" r="7" class="fill-card" />
        <circle :cx="readout.spot.dot.x" :cy="readout.spot.dot.y" r="5" class="fill-foreground" />
      </template>
      <g v-for="entry in geometry.bars" :key="`month-${entry.month}`">
        <line :x1="entry.x" :x2="entry.x" :y1="DEBTS_CHART.height - DEBTS_CHART.bottom + 4" :y2="DEBTS_CHART.height - DEBTS_CHART.bottom + 8" class="stroke-strong" />
        <text :x="entry.x" :y="DEBTS_CHART.height - 3" text-anchor="middle" class="fill-tertiary text-2xs font-medium">
          {{ monthAbbr(entry.month) }}
        </text>
      </g>
    </svg>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium. -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-debts-readout
    >
      <p class="opacity-70">{{ t('peopleScreen.debts.readout', { month: formatMonthKey(readout.month.month, { month: 'long' }) }) }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.month.balance" :currency="currency" :decimals="0" signed /></p>
      <p class="opacity-70">
        {{ t('peopleScreen.debts.readoutToMe') }} <Money :amount="readout.month.owedToMe" :currency="currency" :decimals="0" /> ·
        {{ t('peopleScreen.debts.readoutIOwe') }} <Money :amount="readout.month.iOwe" :currency="currency" :decimals="0" />
      </p>
    </div>
  </div>
</template>
