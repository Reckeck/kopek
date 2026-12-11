<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'

import { RESULT_CHART, type ResultBar, resultChartGeometry } from '@/widgets/tx-result'
import { Money } from '@/entities/currency'
import { chartMonth } from '@/shared/lib/chart-theme'
import { formatMonthKey, numberFormat, pluralForm } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { monthChange } from '../../lib/category-view'
import type { CategoryView } from '../../model/use-category-view'

/**
 * «Полгода» (boards 475463, 476072): a bar per month, the running one dark, the limit's dashed line with its label,
 * «в среднем … · лимит превышен 3 раза из 6» (the desktop keeps the mean in «Лимит»). The readout stands over the month
 * under the pointer or finger, over the running one at rest: «ноябрь, 18 дней · 9 800 ₽ · +23 % к октябрю».
 */
const props = defineProps<{ view: CategoryView }>()
const { t, locale } = useI18n()
const isPhone = useIsPhone()

const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const months = computed(() => props.view.months.value)
const limit = computed(() => props.view.monthsLimit.value ?? 0)
const chart = computed(() =>
  resultChartGeometry(
    months.value.map((month) => month.spent),
    Math.round(width.value) || 318,
    RESULT_CHART.phone,
    limit.value,
  ),
)
const hovered = ref<number | null>(null)
const current = computed(() => hovered.value ?? months.value.length - 1)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  const offset = event.clientX - rect.left
  const { plotLeft, plotRight } = chart.value
  if (offset < plotLeft || offset > plotRight || !months.value.length) return
  hovered.value = Math.min(months.value.length - 1, Math.floor(((offset - plotLeft) / (plotRight - plotLeft)) * months.value.length))
}
const monthLabel = (key: string) => chartMonth(key)
const longName = (key: string) => formatMonthKey(key, { month: 'long' }).toLowerCase()
function tickLabel(value: number) {
  if (value === 0) return '0'
  if (value >= 1_000) return t('txResult.thousands', { value: numberFormat().format(value / 1_000) })
  return numberFormat().format(value)
}
const readout = computed(() => {
  const month = months.value[current.value]
  const bar = chart.value.bars[current.value]
  if (!month || !bar) return null
  const running = !props.view.isPast && current.value === months.value.length - 1
  const name = running
    ? t('budgetCategory.monthSoFar', { month: longName(month.key), days: Number(props.view.today.slice(8)) })
    : longName(month.key)
  const change = monthChange(months.value, current.value)
  const before = months.value[current.value - 1]
  const left = Math.min(Math.max(bar.center, 60), chart.value.plotRight - 56)
  return { month, bar, name, change, before: before ? t(`budgetCategory.toMonth.${Number(before.key.slice(5))}`) : '', left }
})
const barPath = (bar: ResultBar) => {
  const radius = Math.min(3, bar.height, bar.width / 2)
  const bottom = bar.y + bar.height
  const right = bar.x + bar.width
  return `M${bar.x},${bottom}V${bar.y + radius}Q${bar.x},${bar.y} ${bar.x + radius},${bar.y}H${right - radius}Q${right},${bar.y} ${right},${bar.y + radius}V${bottom}Z`
}
const summary = computed(() => props.view.summary.value)
</script>

<template>
  <Card class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3" data-tour="category-months" data-category-months>
    <div class="grid gap-1">
      <h3 class="text-base font-medium">{{ t('budgetCategory.halfYear') }}</h3>
      <p class="min-h-4 text-xs text-muted-foreground">
        <template v-if="isPhone">
          {{ t('budgetCategory.average') }} <Money :amount="summary.average" :currency="props.view.reportCurrency.value" :decimals="0" />
        </template>
        <template v-if="props.view.monthsLimit.value !== null">
          <template v-if="isPhone"> · </template>{{ t(`budgetCategory.overTimes.${pluralForm(summary.over, locale)}`, { count: summary.over, total: months.length }) }}
        </template>
      </p>
    </div>
    <SectionState :loading="props.view.report.isPending.value" :error="props.view.report.error.value" skeleton="chart" @retry="props.view.report.refetch()">
      <div ref="box" class="relative">
        <svg
          :width="Math.round(width) || 318"
          :height="RESULT_CHART.phone"
          class="block touch-pan-y"
          aria-hidden="true"
          @pointermove="track"
          @pointerdown="track"
          @pointerleave="hovered = null"
        >
          <g v-for="(tick, index) in chart.ticks" :key="tick.value">
            <line :x1="chart.plotLeft" :x2="chart.plotRight" :y1="tick.y" :y2="tick.y" :class="index === 0 ? 'stroke-strong' : 'stroke-chart-grid'" stroke-width="1" />
            <text x="0" :y="tick.y + 4" class="fill-tertiary text-2xs font-medium">{{ tickLabel(tick.value) }}</text>
          </g>
          <path
            v-for="(bar, index) in chart.bars"
            :key="months[index]?.key"
            :d="barPath(bar)"
            class="fill-foreground"
            :fill-opacity="index === current ? 1 : 0.5"
            :data-category-bar="months[index]?.key"
          />
          <line
            v-if="chart.average !== null"
            :x1="chart.plotLeft"
            :x2="chart.plotRight"
            :y1="chart.average"
            :y2="chart.average"
            class="stroke-strong"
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
          <text
            v-for="(bar, index) in chart.bars"
            :key="`label-${months[index]?.key}`"
            :x="bar.center"
            :y="RESULT_CHART.phone - 4"
            text-anchor="middle"
            class="fill-tertiary text-2xs font-medium"
          >
            {{ monthLabel(months[index]?.key ?? '') }}
          </text>
        </svg>
        <p
          v-if="chart.average !== null"
          class="pointer-events-none absolute rounded-sm bg-card px-1 text-2xs font-medium text-foreground"
          :style="{ left: `${chart.plotLeft + 2}px`, top: `${chart.average - 8}px` }"
        >
          {{ t('budgetCategory.limitLabel') }} <Money :amount="limit" :currency="props.view.spentCurrency.value" :decimals="0" />
        </p>
        <div
          v-if="readout && hovered !== null"
          class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
          :style="{ left: `${readout.left}px` }"
          data-category-months-readout
        >
          <p class="opacity-70">{{ readout.name }}</p>
          <p class="text-sm tabular-nums"><Money :amount="readout.month.spent" :currency="props.view.reportCurrency.value" :decimals="0" /></p>
          <p v-if="readout.change !== null" class="opacity-70">
            {{ t('budgetCategory.change', { pct: `${readout.change > 0 ? '+' : ''}${readout.change}`, month: readout.before }) }}
          </p>
        </div>
      </div>
    </SectionState>
  </Card>
</template>
