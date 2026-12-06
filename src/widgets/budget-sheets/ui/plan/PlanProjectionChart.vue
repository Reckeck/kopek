<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { chartColors } from '@/shared/lib/chart-theme'
import { Chart } from '@/shared/lib/echarts'
import { ChartLegend, type ChartLegendItem } from '@/shared/ui/chart-legend'

import { lowView } from '../../lib/plan-draft'
import { projectionOption } from '../../lib/projection-chart'

/**
 * Q3 «Will I make it to payday?» (budget rework 5.6): the answer in words first — the lowest balance ahead and its
 * day, red when the money runs out — then the balance of the shown accounts by day: lived days solid, the days ahead
 * dashed, the stored plan as a dotted line under the draft's while they differ.
 */
const props = defineProps<{ preview: PlanPreview }>()
const { t } = useI18n()

const low = computed(() => lowView(props.preview.lowest_after))
const was = computed(() => lowView(props.preview.lowest_before))
const moved = computed(() => props.preview.changed && Math.abs(was.value.balance - low.value.balance) >= 1)
const labels = computed(() => ({
  actual: t('budgetSheets.plan.chart.actual'),
  before: t('budgetSheets.plan.chart.before'),
  after: props.preview.changed ? t('budgetSheets.plan.chart.after') : t('budgetSheets.plan.chart.ahead'),
  low: t('budgetSheets.plan.chart.low'),
}))
const option = computed(() =>
  projectionOption(chartColors(), {
    days: props.preview.projection,
    low: { date: props.preview.lowest_after.date, balance: low.value.balance },
    changed: props.preview.changed,
    currency: props.preview.currency,
    labels: labels.value,
  }),
)
const legend = computed<ChartLegendItem[]>(() => [
  { label: labels.value.actual, tone: 'actual', line: true },
  { label: labels.value.after, tone: 'actual', dashed: true },
  ...(props.preview.changed ? [{ label: labels.value.before, tone: 'reference' as const, dashed: true }] : []),
])
</script>

<template>
  <section class="grid min-w-0 gap-2" data-plan-chart data-tour="plan-chart">
    <p class="text-sm" :class="low.short && 'text-destructive'" data-plan-low>
      <i18n-t :keypath="low.short ? 'budgetSheets.plan.low.short' : 'budgetSheets.plan.low.ok'" tag="span">
        <template #amount><Money class="font-medium" :amount="Math.abs(low.balance)" :currency="props.preview.currency" :decimals="0" /></template>
        <template #day>{{ low.day }}</template>
      </i18n-t>
      <template v-if="low.eve && low.incomeName">{{ t('budgetSheets.plan.low.eve', { name: low.incomeName }) }}</template>
      <template v-else-if="low.incomeDay && low.incomeName">{{ t('budgetSheets.plan.low.next', { name: low.incomeName, day: low.incomeDay }) }}</template>
      <span v-if="moved" class="text-muted-foreground" data-plan-low-was>
        ·
        <i18n-t keypath="budgetSheets.plan.low.was" tag="span">
          <template #amount><Money :amount="was.balance" :currency="props.preview.currency" :decimals="0" /></template>
        </i18n-t>
      </span>
    </p>
    <div class="h-44 min-w-0 md:h-56" data-plan-chart-plot>
      <Chart :option="option" class="h-full w-full" role="img" :aria-label="t('budgetSheets.plan.chart.title')" />
    </div>
    <ChartLegend :items="legend" />
  </section>
</template>
