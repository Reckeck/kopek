<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatMonthKey, numberFormat } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ChartLegend } from '@/shared/ui/chart-legend'

import { INOUT_CHART, inOutGeometry, inOutMonthAt } from '../../lib/inout-chart'
import { monthsNet } from '../../lib/statement'
import AccountCardHead from '../AccountCardHead.vue'

/**
 * «Пришло и ушло» (boards 442759, 1025876): a pair of bars a month — inflow green, outflow ink — with what the
 * months added in the subtitle. The readout stands over the chosen month, or the one under the pointer; a bar's tap
 * or click picks that month for the statement.
 */
const props = defineProps<{ months: StoreMonthRow[]; currency?: string }>()
const month = defineModel<string>('month', { required: true })
const { t, locale } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const chart = computed(() => inOutGeometry(props.months, Math.round(width.value) || INOUT_CHART.width))
const net = computed(() => monthsNet(props.months))

const hovered = ref<number | null>(null)
const current = computed(() => hovered.value ?? props.months.findIndex((row) => row.month === month.value))
const readout = computed(() => {
  const row = props.months[current.value]
  const bar = chart.value.bars[current.value]
  if (!row || !bar) return null
  const inflow = Math.abs(Number(row.inflow))
  const outflow = Math.abs(Number(row.outflow))
  return { row, bar, inflow, outflow, top: Math.min(bar.inflow.y, bar.outflow.y) }
})
const readoutLeft = computed(() => {
  const spot = readout.value?.bar.x ?? 0
  return Math.min(chart.value.width - 92, Math.max(92, spot))
})
function at(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  return inOutMonthAt(event.clientX - rect.left, props.months.length, chart.value.slot)
}
function pick(event: PointerEvent) {
  const index = at(event)
  const row = index === null ? undefined : props.months[index]
  if (row) month.value = row.month
}
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (value >= 1_000_000) return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value)
  if (value >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}
const number = (value: number) => numberFormat({ maximumFractionDigits: 0 }).format(value)
const legend = computed(() => [
  { label: t('accountScreen.statement.inflow'), tone: 'income' as const },
  { label: t('accountScreen.statement.outflow'), tone: 'actual' as const },
])
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="in-out" data-tour="account-statement">
    <AccountCardHead :title="t('accountScreen.statement.chart')" />
    <p class="px-4 text-xs text-muted-foreground">
      <i18n-t :keypath="net >= 0 ? 'accountScreen.statement.more' : 'accountScreen.statement.less'" :plural="props.months.length" tag="span">
        <template #count>{{ props.months.length }}</template>
        <template #sum><Money :amount="Math.abs(net)" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
    </p>
    <div ref="box" class="relative mx-4 mt-2" :style="{ height: `${INOUT_CHART.height}px` }" data-inout-chart>
      <svg
        :width="chart.width"
        :height="INOUT_CHART.height"
        :viewBox="`0 0 ${chart.width} ${INOUT_CHART.height}`"
        class="block cursor-pointer touch-pan-y"
        aria-hidden="true"
        @pointermove="hovered = at($event)"
        @pointerleave="hovered = null"
        @click="pick($event as PointerEvent)"
      >
        <g v-for="tick in chart.ticks" :key="tick.value">
          <line
            :x1="INOUT_CHART.left"
            :x2="chart.width - INOUT_CHART.right"
            :y1="tick.y"
            :y2="tick.y"
            :class="tick.value === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
            stroke-width="1"
          />
          <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
        </g>
        <line
          v-if="readout && hovered !== null"
          :x1="readout.bar.x"
          :x2="readout.bar.x"
          :y1="INOUT_CHART.top - 4"
          :y2="readout.top"
          class="stroke-strong"
          stroke-width="1"
        />
        <g v-for="bar in chart.bars" :key="bar.key">
          <rect :x="bar.inflow.x" :y="bar.inflow.y" :width="chart.barWidth" :height="bar.inflow.height" rx="2" class="fill-chart-income" />
          <rect :x="bar.outflow.x" :y="bar.outflow.y" :width="chart.barWidth" :height="bar.outflow.height" rx="2" class="fill-chart-actual" />
          <text :x="bar.x" :y="INOUT_CHART.height - 4" text-anchor="middle" class="fill-tertiary text-2xs font-medium">
            {{ formatMonthKey(bar.key, { month: 'short' }, locale).replace('.', '') }}
          </text>
        </g>
      </svg>
      <div
        v-if="readout && hovered !== null"
        class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
        :style="{ left: `${readoutLeft}px` }"
        data-inout-readout
      >
        <p class="opacity-70">{{ formatMonthKey(readout.row.month, { month: 'long' }, locale) }}</p>
        <p class="text-sm tabular-nums"><Money :amount="readout.inflow - readout.outflow" :currency="props.currency" :decimals="0" signed /></p>
        <p class="opacity-70 tabular-nums">
          {{ t('accountScreen.statement.pair', { inflow: number(readout.inflow), outflow: number(readout.outflow) }) }}
        </p>
      </div>
    </div>
    <ChartLegend class="px-4 pt-2 pb-4" :items="legend" />
  </Card>
</template>
