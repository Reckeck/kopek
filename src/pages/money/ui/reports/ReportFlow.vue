<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatMoney, formatPct } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ChartLegend } from '@/shared/ui/chart-legend'
import { MetricTile } from '@/shared/ui/metric-tile'
import { PairedBarsChart } from '@/shared/ui/paired-bars-chart'
import { SectionState } from '@/shared/ui/section-state'

import { monthShort } from '../../lib/reports-view'
import type { ReportsScreen } from '../../model/use-reports'
import ReportInsights from './ReportInsights.vue'

/**
 * «Поток»: four figures of the 12 months ending in the shown one — what came in, what was spent, what stayed and the
 * share of the income that is — and the two bars of every month with the line of what stayed.
 */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const view = computed(() => props.screen.flow.value)
const currency = computed(() => props.screen.currency.value)
const items = computed(() =>
  (view.value?.months ?? []).map((row) => ({ label: monthShort(row.month), first: row.income, second: row.spent, net: row.net })),
)
const legend = computed(() => [
  { label: t('budgetReports.flow.legendIncome'), tone: 'income' as const },
  { label: t('budgetReports.flow.legendSpent'), tone: 'actual' as const },
  { label: t('budgetReports.flow.legendNet'), tone: 'accent' as const, line: true },
])
const summary = computed(() =>
  t('budgetReports.flow.summary', {
    income: formatMoney(view.value?.income, { currency: currency.value, decimals: 0 }),
    spent: formatMoney(view.value?.spent, { currency: currency.value, decimals: 0 }),
    net: formatMoney(view.value?.net, { currency: currency.value, decimals: 0 }),
    count: items.value.length,
  }),
)
</script>

<template>
  <SectionState
    :loading="props.screen.queries.flow.isPending.value"
    :error="props.screen.queries.flow.error.value"
    :empty="!view?.hasData"
    :empty-title="t('budgetReports.empty')"
    skeleton="report"
    @retry="props.screen.queries.flow.refetch()"
  >
    <div class="grid gap-4" data-report-flow>
      <div class="grid grid-cols-2 gap-4 @3xl:grid-cols-4" data-report-kpis>
        <MetricTile :label="t('budgetReports.flow.income')" data-kpi="income">
          <Money :amount="view?.income" :currency="currency" :decimals="0" />
        </MetricTile>
        <MetricTile :label="t('budgetReports.flow.spent')" data-kpi="spent">
          <Money :amount="view?.spent" :currency="currency" :decimals="0" />
        </MetricTile>
        <MetricTile :label="(view?.net ?? 0) < 0 ? t('budgetReports.flow.netLoss') : t('budgetReports.flow.net')" data-kpi="net">
          <Money :amount="view?.net" :currency="currency" :decimals="0" signed colored />
        </MetricTile>
        <MetricTile :label="t('budgetReports.flow.rate')" data-kpi="rate">
          {{ view?.rate === null || view?.rate === undefined ? '—' : formatPct(view.rate, { decimals: 0 }) }}
        </MetricTile>
      </div>
      <Card class="grid gap-3" data-report-chart>
        <p class="text-sm font-medium">{{ t('budgetReports.flow.chart') }}</p>
        <!-- money: plain — the chart's spoken summary for a screen reader, not a figure on the page -->
        <PairedBarsChart :items="items" :alt="summary" />
        <ChartLegend :items="legend" />
        <ReportInsights :insights="props.screen.flowInsights.value" :currency="currency" />
      </Card>
    </div>
  </SectionState>
</template>
