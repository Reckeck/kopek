<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatMonthKey, formatMoney, formatPct } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ChartLegend } from '@/shared/ui/chart-legend'
import { MetricTile } from '@/shared/ui/metric-tile'
import { PairedBarsChart } from '@/shared/ui/paired-bars-chart'
import { SectionState } from '@/shared/ui/section-state'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { monthShort } from '../../lib/reports-view'
import type { ReportsScreen } from '../../model/use-reports'

/**
 * «Год»: the year's savings and their share of the income, the best and the worst month, the two bars of every month
 * and the month table under them.
 */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const view = computed(() => props.screen.year.value)
const currency = computed(() => props.screen.currency.value)
const monthName = (key: string | null) => {
  if (!key) return '—'
  const name = formatMonthKey(key, { month: 'long' })
  return name.charAt(0).toUpperCase() + name.slice(1)
}
const items = computed(() =>
  (view.value?.months ?? []).map((row) => ({ label: monthShort(row.month), first: row.income, second: row.spent, net: row.saved })),
)
const legend = computed(() => [
  { label: t('budgetReports.flow.legendIncome'), tone: 'income' as const },
  { label: t('budgetReports.flow.legendSpent'), tone: 'actual' as const },
  { label: t('budgetReports.flow.legendNet'), tone: 'accent' as const, line: true },
])
const summary = computed(() =>
  t('budgetReports.year.summary', {
    year: view.value?.year ?? '',
    income: formatMoney(view.value?.months.reduce((sum, row) => sum + row.income, 0), { currency: currency.value, decimals: 0 }),
    spent: formatMoney(view.value?.months.reduce((sum, row) => sum + row.spent, 0), { currency: currency.value, decimals: 0 }),
    saved: formatMoney(view.value?.saved, { currency: currency.value, decimals: 0 }),
  }),
)
const pct = (value: number | null) => (value === null ? '—' : formatPct(value, { decimals: 0 }))
</script>

<template>
  <SectionState
    :loading="props.screen.queries.year.isPending.value"
    :error="props.screen.queries.year.error.value"
    :empty="!view?.hasData"
    :empty-title="t('budgetReports.empty')"
    skeleton="report"
    @retry="props.screen.queries.year.refetch()"
  >
    <div class="grid gap-4" data-report-year>
      <div class="grid grid-cols-2 gap-4 @3xl:grid-cols-4" data-report-kpis>
        <MetricTile :label="t('budgetReports.year.saved')" data-kpi="saved">
          <Money :amount="view?.saved" :currency="currency" :decimals="0" signed colored />
        </MetricTile>
        <MetricTile :label="t('budgetReports.year.rate')" data-kpi="rate">{{ pct(view?.savedPct ?? null) }}</MetricTile>
        <MetricTile :label="t('budgetReports.year.best')" data-kpi="best">{{ monthName(view?.best ?? null) }}</MetricTile>
        <MetricTile :label="t('budgetReports.year.worst')" data-kpi="worst">{{ monthName(view?.worst ?? null) }}</MetricTile>
      </div>
      <Card class="grid gap-3" data-report-chart>
        <!-- money: plain — the chart's spoken summary for a screen reader, not a figure on the page -->
        <PairedBarsChart :items="items" :alt="summary" />
        <ChartLegend :items="legend" />
      </Card>
      <Card flush class="overflow-hidden" data-report-table>
        <Table>
          <TableHeader>
            <TableRow plain>
              <TableHead>{{ t('budgetReports.year.month') }}</TableHead>
              <TableHead class="text-right">{{ t('budgetReports.year.income') }}</TableHead>
              <TableHead class="text-right">{{ t('budgetReports.year.spent') }}</TableHead>
              <TableHead class="text-right">{{ t('budgetReports.year.savedCol') }}</TableHead>
              <TableHead class="text-right">{{ t('budgetReports.year.rateCol') }}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="row in view?.months ?? []" :key="row.month" plain :data-year-row="row.month">
              <TableCell class="capitalize">{{ formatMonthKey(row.month, { month: 'long' }) }}</TableCell>
              <template v-if="!row.empty">
                <TableCell class="text-right tabular-nums"><Money :amount="row.income" :currency="currency" :decimals="0" /></TableCell>
                <TableCell class="text-right tabular-nums"><Money :amount="row.spent" :currency="currency" :decimals="0" /></TableCell>
                <TableCell class="text-right tabular-nums"><Money :amount="row.saved" :currency="currency" :decimals="0" signed colored /></TableCell>
                <TableCell class="text-right tabular-nums">{{ pct(row.savedPct) }}</TableCell>
              </template>
              <TableCell v-else colspan="4" class="text-right text-muted-foreground">—</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Card>
    </div>
  </SectionState>
</template>
