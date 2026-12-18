<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { chartColors } from '@/shared/lib/chart-theme'
import { Chart } from '@/shared/lib/echarts'
import { Card } from '@/shared/ui/card'
import { ChartLegend, type ChartLegendItem } from '@/shared/ui/chart-legend'
import { Interactive } from '@/shared/ui/interactive'

import type { MonthChartModel } from '../../lib/month-chart'
import { monthChartOption } from '../../lib/month-chart-option'
import type { BudgetPage } from '../../model/use-budget-page'

/**
 * M2, the non-mandatory spending by day, cumulative: spent up to today, the dashed forecast to the month's end, the
 * usual month inside its band, the level available; three figures under it open the non-mandatory group. The plot
 * takes the card's width, so a phone never cuts it.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; model: MonthChartModel }>()
const { t } = useI18n()

const currency = computed(() => props.flow.currency)
const labels = computed(() => ({
  spent: t('monthBudget.chartBlock.legend.spent'),
  forecast: t('monthBudget.chartBlock.legend.forecast'),
  usual: t('monthBudget.chartBlock.legend.usual'),
  pool: t('monthBudget.chartBlock.legend.pool'),
}))
const option = computed(() =>
  monthChartOption(chartColors(), { model: props.model, currency: currency.value, labels: labels.value }),
)
const legend = computed<ChartLegendItem[]>(() => [
  { label: labels.value.spent, tone: 'actual', line: true },
  ...(props.model.forecast.some((value) => value !== null)
    ? [{ label: labels.value.forecast, tone: 'actual' as const, dashed: true }]
    : []),
  ...(props.model.usual.some((value) => value !== null) ? [{ label: labels.value.usual, tone: 'reference' as const }] : []),
  ...(props.model.pool !== null ? [{ label: labels.value.pool, tone: 'over' as const, dashed: true }] : []),
])
const figures = computed(() => props.model.figures)
const vsUsualTone = computed(() => {
  const delta = figures.value.vsUsual
  if (delta === null || Math.abs(delta) < 1) return ''
  return delta > 0 ? 'text-destructive' : 'text-success'
})
const toEndLabel = computed(() =>
  props.flow.running
    ? t('monthBudget.chartBlock.figure.toEnd', { day: props.model.days.length })
    : t('monthBudget.chartBlock.figure.left'),
)
</script>

<template>
  <Card class="grid min-w-0 gap-3" :data-month-chart="props.flow.month" data-tour="month-chart">
    <h3 class="text-base font-medium">{{ t('monthBudget.chartBlock.title') }}</h3>
    <div class="h-48 w-full min-w-0 md:h-56" data-month-chart-plot>
      <Chart :option="option" class="h-full w-full" role="img" :aria-label="t('monthBudget.chartBlock.aria')" />
    </div>
    <ChartLegend :items="legend" />
    <Interactive
      as="button"
      type="button"
      kind="row"
      bleed
      class="grid w-full min-w-0 grid-cols-3 gap-2 rounded-md border-t pt-3 text-left"
      :aria-label="t('monthBudget.chartBlock.open')"
      data-month-chart-figures
      @click="props.page.pick('flexible')"
    >
      <span class="grid min-w-0 gap-0.5" data-chart-figure="spent">
        <span class="truncate text-xs text-muted-foreground">{{ t('monthBudget.chartBlock.figure.spent') }}</span>
        <Money class="font-medium" :amount="figures.spent" :currency="currency" :decimals="0" />
      </span>
      <span v-if="figures.vsUsual !== null" class="grid min-w-0 gap-0.5" data-chart-figure="vs-usual">
        <span class="truncate text-xs text-muted-foreground">{{ t('monthBudget.chartBlock.figure.vsUsual') }}</span>
        <Money class="font-medium" :class="vsUsualTone" :amount="figures.vsUsual" :currency="currency" :decimals="0" signed />
      </span>
      <span v-if="figures.toEnd !== null" class="col-start-3 grid min-w-0 gap-0.5" data-chart-figure="to-end">
        <span class="truncate text-xs text-muted-foreground">{{ toEndLabel }}</span>
        <span class="font-medium" :class="figures.toEnd < 0 && 'text-destructive'">
          <template v-if="props.flow.running">≈ </template><Money :amount="figures.toEnd" :currency="currency" :decimals="0" />
        </span>
      </span>
    </Interactive>
  </Card>
</template>
