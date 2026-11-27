<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { Money } from '@/entities/currency'
import { formatMonthKey, formatPct, numberFormat } from '@/shared/lib/format'

import { MONTHS_CHART, monthsGeometry } from '../lib/months-geometry'
import type { MonthBar } from '../lib/utility-months'

/**
 * Chart/Utilities by month (boards 482279, 1029216): this year's bars over last year's bands, the bill month in ink,
 * the average as a dashed line with its label. The readout (month, sum, change to a year ago and its cause) shows only
 * under the pointer or finger.
 */
const props = defineProps<{ bars: MonthBar[]; average: number | null; currency: string; height: number; everyOther?: boolean }>()
const { t } = useI18n()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const geometry = computed(() => monthsGeometry(props.bars, props.average, Math.round(width.value) || 318, props.height))

function tickLabel(value: number) {
  if (value === 0) return '0'
  if (value >= 1_000) return t('homeScreen.forecast.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}
const monthShort = (period: string) => formatMonthKey(period, { month: 'short' }).replace('.', '').slice(0, 3).toLowerCase()
const showLabel = (index: number) => !props.everyOther || (props.bars.length - 1 - index) % 2 === 0

const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  const index = Math.floor((event.clientX - rect.left - MONTHS_CHART.left) / geometry.value.slot)
  hovered.value = index >= 0 && index < props.bars.length ? index : null
}
const readout = computed(() => {
  if (hovered.value === null) return null
  const bar = props.bars[hovered.value]
  const spot = geometry.value.bars[hovered.value]
  if (!bar || !spot) return null
  const left = Math.min(geometry.value.width - 96, Math.max(96, spot.center))
  const year = formatMonthKey(`${Number(bar.period.slice(0, 4)) - 1}${bar.period.slice(4)}`, { month: 'long', year: 'numeric' })
  const change =
    bar.changePct === null
      ? null
      : t('utilitiesScreen.months.vsYear', { pct: formatPct(bar.changePct, { signed: true, decimals: 0 }), month: year.toLowerCase() })
  return { bar, spot, left, change }
})
</script>

<template>
  <div ref="box" class="relative" :style="{ height: `${props.height}px` }" data-utility-months-chart>
    <svg
      :width="geometry.width"
      :height="props.height"
      :viewBox="`0 0 ${geometry.width} ${props.height}`"
      class="block touch-pan-y"
      aria-hidden="true"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
    >
      <g v-for="(tick, position) in geometry.ticks" :key="tick.value">
        <line :x1="MONTHS_CHART.left" :x2="geometry.width" :y1="tick.y" :y2="tick.y" :class="position === 0 ? 'stroke-strong' : 'stroke-chart-grid'" stroke-width="1" />
        <text :x="MONTHS_CHART.left - 6" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
      </g>
      <g v-for="(spot, index) in geometry.bars" :key="props.bars[index].period">
        <rect
          v-if="spot.band !== null"
          :x="spot.center - spot.bandWidth / 2"
          :y="spot.band"
          :width="spot.bandWidth"
          :height="Math.max(0, geometry.zero - spot.band)"
          rx="2"
          class="fill-chart-band"
        />
        <rect
          :x="spot.x"
          :y="spot.y"
          :width="spot.width"
          :height="Math.max(0, geometry.zero - spot.y)"
          rx="2"
          :class="index === props.bars.length - 1 ? 'fill-chart-actual' : 'fill-chart-heat-3'"
        />
        <text v-if="showLabel(index)" :x="spot.center" :y="props.height - 6" text-anchor="middle" class="fill-tertiary text-2xs font-medium">
          {{ monthShort(props.bars[index].period) }}
        </text>
      </g>
      <line
        v-if="geometry.average !== null"
        :x1="MONTHS_CHART.left"
        :x2="geometry.width"
        :y1="geometry.average"
        :y2="geometry.average"
        class="stroke-foreground"
        stroke-width="1"
        stroke-dasharray="4 3"
      />
      <line v-if="readout" :x1="readout.spot.center" :x2="readout.spot.center" :y1="0" :y2="readout.spot.y" class="stroke-strong" stroke-width="1" />
    </svg>
    <p
      v-if="geometry.average !== null && props.average !== null"
      class="pointer-events-none absolute rounded-sm bg-card px-1 text-2xs font-medium text-foreground"
      :style="{ left: `${MONTHS_CHART.left + 2}px`, top: `${geometry.average - 8}px` }"
      data-utility-average
    >
      {{ t('utilitiesScreen.months.average') }} <Money :amount="props.average" :currency="props.currency" :decimals="0" />
    </p>
    <div
      v-if="readout && hovered !== null"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readout.left}px` }"
      data-utility-readout
    >
      <p class="opacity-70">{{ formatMonthKey(readout.bar.period, { month: 'long' }).toLowerCase() }}</p>
      <p class="text-sm tabular-nums"><Money :amount="readout.bar.total" :currency="props.currency" :decimals="0" /></p>
      <p v-if="readout.change" class="opacity-70">{{ readout.change }}<template v-if="readout.bar.cause">: {{ readout.bar.cause.toLowerCase() }}</template></p>
    </div>
  </div>
</template>
