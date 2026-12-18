<script setup lang="ts">
import { type ComputedRef, computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatMonthKey, formatMoney, formatPct } from '@/shared/lib/format'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Card } from '@/shared/ui/card'
import { ChartLegend } from '@/shared/ui/chart-legend'
import { LinesChart } from '@/shared/ui/lines-chart'
import { MetricTile } from '@/shared/ui/metric-tile'
import { SectionState } from '@/shared/ui/section-state'

import { type InflationView, monthTicks } from '../../lib/reports-view'
import type { ReviewScreen } from '../../model/use-review'

/** The capital part of «Инфляция» (advanced level): the net worth in the money of each month against the same restated in today's, and the three figures. */
/** What it reads of its page: the inflation query, its view and the currency (the reports page or «Итоги»). */
const props = defineProps<{
  screen: {
    queries: Pick<ReviewScreen['queries'], 'inflation'>
    inflation: ComputedRef<InflationView | null>
    currency: ComputedRef<string>
  }
}>()
const { t } = useI18n()
const view = computed(() => props.screen.inflation.value)
const currency = computed(() => props.screen.currency.value)
const series = computed(() => [
  { key: 'real', label: t('budgetReports.inflation.real'), values: view.value?.real ?? [], tone: 'reference' as const, dashed: true },
  { key: 'nominal', label: t('budgetReports.inflation.nominal'), values: view.value?.nominal ?? [], tone: 'actual' as const },
])
const ticks = computed(() => monthTicks(view.value?.months ?? []))
const legend = computed(() => [
  { label: t('budgetReports.inflation.nominal'), tone: 'actual' as const, line: true },
  { label: t('budgetReports.inflation.real'), tone: 'reference' as const, dashed: true },
])
const readoutValue = (value: number) => formatMoney(value, { currency: currency.value, decimals: 0 })
const summary = computed(() =>
  t('budgetReports.inflation.summary', {
    nominal: formatMoney(view.value?.nominal.at(-1), { currency: currency.value, decimals: 0 }),
    real: formatMoney(view.value?.real.at(-1), { currency: currency.value, decimals: 0 }),
  }),
)
const pct = (value: number | null) => (value === null ? '—' : formatPct(value, { decimals: 1, signed: true }))
</script>

<template>
  <SectionState
    :loading="props.screen.queries.inflation.isPending.value"
    :error="props.screen.queries.inflation.error.value"
    :empty="!view?.hasData"
    :empty-title="t('budgetReports.empty')"
    skeleton="report"
    @retry="props.screen.queries.inflation.refetch()"
  >
    <div class="grid gap-4" data-report-capital>
      <h3 class="heading-section">{{ t('budgetReports.inflation.heading') }}</h3>
      <div class="grid grid-cols-2 gap-4 @3xl:grid-cols-3" data-report-kpis>
        <MetricTile :label="t('budgetReports.inflation.nominalChange')" data-kpi="nominal">{{ pct(view?.nominalChange ?? null) }}</MetricTile>
        <MetricTile :label="t('budgetReports.inflation.realChange')" data-kpi="real">{{ pct(view?.realChange ?? null) }}</MetricTile>
        <MetricTile :label="t('budgetReports.inflation.rate')" data-kpi="rate">
          {{ view?.rate === null || view?.rate === undefined ? '—' : formatPct(view.rate, { decimals: 1 }) }}
        </MetricTile>
      </div>
      <Card class="grid gap-3" data-report-chart>
        <p class="text-sm font-medium">{{ t('budgetReports.inflation.title') }}</p>
        <!-- money: plain — the chart's spoken summary for a screen reader, not a figure on the page -->
        <LinesChart
          :series="series"
          :ticks="ticks"
          :rest-index="(view?.months.length ?? 1) - 1"
          :heading-of="(index: number) => formatMonthKey(view?.months[index] ?? '')"
          :value-text="readoutValue"
          :alt="summary"
        />
        <ChartLegend :items="legend" />
        <Alert v-if="view?.rate === null" variant="muted">
          <AlertDescription class="text-foreground">{{ t('budgetReports.inflation.noRate') }}</AlertDescription>
        </Alert>
      </Card>
    </div>
  </SectionState>
</template>
