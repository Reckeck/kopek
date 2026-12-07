<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { numberFormat } from '@/shared/lib/format'

import { FLOW_CHART, flowChartGeometry, shownMonths } from '../../lib/flow-chart'
import type { FlowMonth } from '../../lib/report-flow'
import { monthShort } from '../../lib/reports-view'

/**
 * The «Поток» chart (budget rework 5.6, Q5): per month the income bar beside the spending bar, mandatory under
 * flexible; the usual month's spending as a dashed line across; the running month lighter, with its spending still
 * ahead as a dashed outline. What stayed is not a line on the money axis: it is a row of signed numbers under the
 * month names. A column selects its month (it never navigates). A narrow chart draws the last six months.
 */
const props = defineProps<{
  months: FlowMonth[]
  usualSpent: number | null
  picked: string | null
  /** The spoken summary with the key numbers; the chart is an image for a screen reader. */
  alt: string
}>()
const emit = defineEmits<{ pick: [month: string] }>()
const { t } = useI18n()
const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const boxWidth = computed(() => Math.round(width.value) || 320)
const geometry = computed(() => flowChartGeometry(shownMonths(props.months, boxWidth.value), boxWidth.value, props.usualSpent))
const compact = numberFormat({ notation: 'compact', maximumFractionDigits: 1 })
const signedTenth = numberFormat({ maximumFractionDigits: 1, signDisplay: 'exceptZero' })
const signedWhole = numberFormat({ maximumFractionDigits: 0, signDisplay: 'exceptZero' })
/** One unit for the whole row: in thousands once any month passes a thousand, named once under the row's label. */
const inThousands = computed(() => geometry.value.bands.some((band) => Math.abs(band.net) >= 1000))
/** What stayed, short enough for a narrow column: «+78», «−21,8» in thousands, whole numbers below a thousand. */
const signed = (value: number) => {
  if (!inThousands.value) return signedWhole.format(value)
  const thousands = value / 1000
  return (Math.abs(thousands) < 10 ? signedTenth : signedWhole).format(thousands)
}
</script>

<template>
  <div ref="box" class="w-full" :style="{ height: `${FLOW_CHART.height}px` }" data-flow-months-chart>
    <svg
      :width="geometry.width"
      :height="FLOW_CHART.height"
      :viewBox="`0 0 ${geometry.width} ${FLOW_CHART.height}`"
      class="block"
      role="img"
      :aria-label="props.alt"
    >
      <title>{{ props.alt }}</title>
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line
          :x1="FLOW_CHART.left"
          :x2="geometry.width - FLOW_CHART.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="tick.value === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text :x="FLOW_CHART.left - 6" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">
          {{ compact.format(tick.value) }}
        </text>
      </g>
      <text :x="FLOW_CHART.left - 6" :y="geometry.netY" text-anchor="end" class="fill-tertiary text-2xs font-medium">
        {{ t('budgetReports.flow.netRow') }}
      </text>
      <text
        v-if="inThousands"
        :x="FLOW_CHART.left - 6"
        :y="geometry.netY + 12"
        text-anchor="end"
        class="fill-tertiary text-2xs font-medium"
        data-flow-net-unit
      >
        {{ t('budgetReports.flow.netThousands') }}
      </text>
      <g v-for="band in geometry.bands" :key="band.month" :data-flow-month="band.month" :data-partial="band.partial || undefined">
        <rect v-if="band.month === props.picked" v-bind="band.hit" rx="4" class="fill-chart-wash" data-flow-month-picked />
        <g :opacity="band.partial ? 0.55 : 1">
          <rect v-bind="band.income" rx="2" class="fill-chart-income" data-bar="income" />
          <rect v-bind="band.fixed" class="fill-chart-actual" data-bar="fixed" />
          <rect v-bind="band.flexible" class="fill-chart-reference" data-bar="flexible" />
        </g>
        <rect
          v-if="band.ahead"
          v-bind="band.ahead"
          fill="none"
          class="stroke-chart-reference"
          stroke-width="1"
          stroke-dasharray="3 2"
          data-bar="forecast"
        />
        <text :x="band.center" :y="geometry.labelY" text-anchor="middle" class="fill-tertiary text-2xs font-medium">
          {{ monthShort(band.month) }}{{ band.partial ? '*' : '' }}
        </text>
        <text
          :x="band.center"
          :y="geometry.netY"
          text-anchor="middle"
          class="text-2xs font-medium tabular-nums"
          :class="band.net < 0 ? 'fill-destructive' : 'fill-success'"
          data-flow-net
        >
          {{ signed(band.net) }}
        </text>
        <!-- biome-ignore lint/a11y/useSemanticElements: a column of an SVG chart cannot be a button element; the keyboard picks a month in the table under the chart. -->
        <rect
          v-bind="band.hit"
          fill="transparent"
          class="cursor-pointer"
          role="button"
          tabindex="-1"
          :aria-label="monthShort(band.month)"
          @click="emit('pick', band.month)"
          @keydown.enter="emit('pick', band.month)"
        />
      </g>
      <line
        v-if="geometry.usualY !== null"
        :x1="FLOW_CHART.left"
        :x2="geometry.width - FLOW_CHART.right"
        :y1="geometry.usualY"
        :y2="geometry.usualY"
        class="pointer-events-none stroke-chart-accent"
        stroke-width="1.5"
        stroke-dasharray="5 4"
        data-flow-usual
      />
    </svg>
  </div>
</template>
