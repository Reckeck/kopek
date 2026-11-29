<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatMonthKey, numberFormat, pluralForm } from '@/shared/lib/format'

import { RESULT_CHART, resultChartGeometry } from '../lib/result-chart'
import type { ResultMonth } from '../lib/result-stats'

/**
 * Chart/Selection by month (boards 409005, 409535): a bar per month, the dashed «в среднем» line with its
 * label, the value column, every month named under its bar (every other one when they crowd). The
 * readout (Chart/Tooltip) stands over the bar under the pointer or finger; at rest over the biggest month.
 * A bar's tap or click says which month (`pick`).
 */
const props = defineProps<{ months: ResultMonth[]; average: number; currency?: string; height: number }>()
const emit = defineEmits<{ pick: [key: string] }>()
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const values = computed(() => props.months.map((month) => Math.abs(month.total)))
const chart = computed(() => resultChartGeometry(values.value, Math.round(width.value) || 318, props.height, props.average))
const crowded = computed(() => (chart.value.plotRight - chart.value.plotLeft) / Math.max(props.months.length, 1) < 34)

const hovered = ref<number | null>(null)
const biggest = computed(() => values.value.indexOf(Math.max(...values.value)))
const current = computed(() => hovered.value ?? biggest.value)
function barAt(event: PointerEvent): number | null {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  const offset = event.clientX - rect.left
  const { plotLeft, plotRight } = chart.value
  if (offset < plotLeft || offset > plotRight || !props.months.length) return null
  return Math.min(props.months.length - 1, Math.floor(((offset - plotLeft) / (plotRight - plotLeft)) * props.months.length))
}
function track(event: PointerEvent) {
  const index = barAt(event)
  if (index !== null) hovered.value = index
}
function pick(event: PointerEvent) {
  const index = barAt(event)
  const month = index === null ? undefined : props.months[index]
  if (month) emit('pick', month.key)
}

/** «янв», «фев»: three letters, as on the board (the locale's own short form is «февр.»). */
const monthLabel = (key: string) => formatMonthKey(key, { month: 'short' }).replace(/\.$/, '').slice(0, 3)
/** «6 тыс», «0»; past a million the locale's short form. */
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (value >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (value >= 1_000) return t('txResult.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}
const readout = computed(() => {
  const month = props.months[current.value]
  const bar = chart.value.bars[current.value]
  if (!month || !bar || !month.count) return null
  const left = Math.min(Math.max(bar.center, 60), chart.value.plotRight - 58)
  return { month, bar, left, name: formatMonthKey(month.key, { month: 'long' }).toLowerCase() }
})
/** Rounded on top only (radius 3), flat on the zero line. */
const barPath = (bar: { x: number; y: number; width: number; height: number }) => {
  const radius = Math.min(3, bar.height, bar.width / 2)
  const bottom = bar.y + bar.height
  const right = bar.x + bar.width
  const top = `Q${bar.x},${bar.y} ${bar.x + radius},${bar.y}H${right - radius}Q${right},${bar.y} ${right},${bar.y + radius}`
  return `M${bar.x},${bottom}V${bar.y + radius}${top}V${bottom}Z`
}
</script>

<template>
  <div ref="box" class="relative" data-tx-result-chart>
    <svg
      :width="Math.round(width) || 318"
      :height="props.height"
      class="block touch-pan-y"
      aria-hidden="true"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
      @click="pick"
    >
      <g v-for="(tick, index) in chart.ticks" :key="tick.value">
        <line
          :x1="chart.plotLeft"
          :x2="chart.plotRight"
          :y1="tick.y"
          :y2="tick.y"
          :class="index === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <path
        v-for="(bar, index) in chart.bars"
        :key="props.months[index]?.key"
        :d="barPath(bar)"
        class="fill-foreground"
        :fill-opacity="index === current ? 1 : 0.55"
        :data-tx-result-bar="props.months[index]?.key"
      />
      <line
        v-if="chart.average !== null"
        :x1="chart.plotLeft"
        :x2="chart.plotRight"
        :y1="chart.average"
        :y2="chart.average"
        class="stroke-muted-foreground"
        stroke-width="1"
        stroke-dasharray="4 4"
      />
      <line
        v-if="readout && hovered !== null"
        :x1="readout.bar.center"
        :x2="readout.bar.center"
        :y1="RESULT_CHART.top - 8"
        :y2="readout.bar.y"
        class="stroke-strong"
        stroke-width="1"
      />
      <template v-for="(bar, index) in chart.bars" :key="`label-${props.months[index]?.key}`">
        <text
          v-if="!crowded || index % 2 === 0"
          :x="bar.center"
          :y="props.height - 4"
          text-anchor="middle"
          class="fill-tertiary text-2xs font-medium"
        >
          {{ monthLabel(props.months[index]?.key ?? '') }}
        </text>
      </template>
    </svg>
    <!-- Reference label: «в среднем 3 490 ₽» on the card's fill, over the dashed line. -->
    <p
      v-if="chart.average !== null"
      class="pointer-events-none absolute rounded-sm bg-card px-1 text-2xs font-medium text-muted-foreground"
      :style="{ left: `${chart.plotLeft + 2}px`, top: `${chart.average - 8}px` }"
    >
      {{ t('txResult.average') }} <Money :amount="props.average" :currency="props.currency" :decimals="0" />
    </p>
    <!-- Chart/Tooltip: dark, radius 8, 11 / 14 / 11 Medium. -->
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readout.left}px` }"
      data-tx-result-readout
    >
      <p class="opacity-70">{{ readout.name }}</p>
      <p class="text-sm tabular-nums"><Money :amount="Math.abs(readout.month.total)" :currency="props.currency" :decimals="0" /></p>
      <p class="opacity-70">{{ t(`filter.result.count.${pluralForm(readout.month.count, locale)}`, { count: readout.month.count }) }}</p>
    </div>
  </div>
</template>
