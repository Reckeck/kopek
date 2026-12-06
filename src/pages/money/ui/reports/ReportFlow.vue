<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatMoney } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Card } from '@/shared/ui/card'
import { ChartLegend } from '@/shared/ui/chart-legend'
import { SectionState } from '@/shared/ui/section-state'

import { monthTitle } from '../../lib/month-title'
import type { ReportsScreen } from '../../model/use-reports'
import ReportFlowChart from './ReportFlowChart.vue'
import ReportFlowMonth from './ReportFlowMonth.vue'
import ReportFlowTable from './ReportFlowTable.vue'
import ReportSkipped from './ReportSkipped.vue'

/**
 * «Поток» (budget rework W6, chart Q5) — does a month make ends meet, and how does it compare with the others. Read
 * top down: one sentence (what usually stays), the months as bars with what stayed under them, the best and the worst
 * month, the picked month's figures, then the table of every month.
 */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const view = computed(() => props.screen.flow.value)
const currency = computed(() => props.screen.currency.value)
const picked = computed(() => props.screen.picked.value)
const legend = computed(() => [
  { label: t('budgetReports.flow.legendIncome'), tone: 'income' as const },
  { label: t('budgetReports.flow.legendFixed'), tone: 'actual' as const },
  { label: t('budgetReports.flow.legendFlexible'), tone: 'reference' as const },
  ...(view.value?.usualSpent != null ? [{ label: t('budgetReports.flow.legendUsual'), tone: 'accent' as const, dashed: true }] : []),
])
const money = (value: number | undefined) => formatMoney(value, { currency: currency.value, decimals: 0 })
const summary = computed(() => {
  const months = view.value?.months ?? []
  const sum = (pick: (row: (typeof months)[number]) => number) => months.reduce((total, row) => total + pick(row), 0)
  return t('budgetReports.flow.summary', {
    income: money(sum((row) => row.income)),
    spent: money(sum((row) => row.spent)),
    net: money(sum((row) => row.net)),
    count: months.length,
  })
})
const runningMonth = computed(() => view.value?.months.find((row) => row.partial) ?? null)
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
    <div v-if="view" class="grid gap-4" data-report-flow>
      <p class="text-base" data-flow-sentence>
        <i18n-t v-if="view.usualNet !== null" :keypath="view.usualNet < 0 ? 'budgetReports.flow.usualShort' : 'budgetReports.flow.usual'" tag="span">
          <template #net><b class="font-semibold"><Money :amount="Math.abs(view.usualNet)" :currency="currency" :decimals="0" /></b></template>
          <template #spent><Money :amount="view.usualSpent" :currency="currency" :decimals="0" /></template>
          <template #count>{{ view.usualMonths }}</template>
        </i18n-t>
        <span v-else class="text-muted-foreground">{{ t('budgetReports.flow.few') }}</span>
      </p>
      <Card class="grid gap-3" data-report-chart>
        <p class="text-sm font-medium">
          {{ t('budgetReports.flow.chart') }}
          <span class="font-normal text-muted-foreground">· {{ t(`reportBasis.${props.screen.basis.value}`).toLowerCase() }}</span>
        </p>
        <!-- money: plain — the chart's spoken summary for a screen reader, not a figure on the page -->
        <ReportFlowChart :months="view.months" :usual-spent="view.usualSpent" :picked="picked?.month ?? null" :alt="summary" @pick="props.screen.pick" />
        <ChartLegend :items="legend" />
        <p v-if="view.running && runningMonth" class="text-xs text-muted-foreground" data-flow-running>
          * {{ t('budgetReports.flow.running', { month: monthTitle(view.running.month, false), elapsed: view.running.elapsed, total: view.running.total }) }}
          <i18n-t v-if="runningMonth.forecast !== null" keypath="budgetReports.flow.forecast" tag="span">
            <template #amount><Money :amount="runningMonth.forecast" :currency="currency" :decimals="0" /></template>
          </i18n-t>
        </p>
        <ul v-if="view.best" class="flex flex-wrap gap-2" data-flow-extremes>
          <li>
            <Badge variant="neutral" class="h-auto whitespace-normal py-1 font-medium" data-flow-best>
              <i18n-t keypath="budgetReports.flow.best" tag="span">
                <template #month>{{ monthTitle(view.best.month) }}</template>
                <template #amount><Money :amount="view.best.net" :currency="currency" :decimals="0" signed /></template>
              </i18n-t>
            </Badge>
          </li>
          <li v-if="view.worst">
            <Badge variant="neutral" class="h-auto whitespace-normal py-1 font-medium" data-flow-worst>
              <i18n-t keypath="budgetReports.flow.worst" tag="span">
                <template #month>{{ monthTitle(view.worst.month) }}</template>
                <template #amount><Money :amount="view.worst.net" :currency="currency" :decimals="0" signed /></template>
              </i18n-t>
            </Badge>
          </li>
        </ul>
      </Card>
      <ReportFlowMonth v-if="picked" :month="picked" :currency="currency" :running="view.running" />
      <ReportFlowTable :months="view.months" :currency="currency" :picked="picked?.month ?? null" @pick="props.screen.pick" />
      <ReportSkipped :count="props.screen.skipped.value" :from="props.screen.first.value" :to="props.screen.month.value" />
    </div>
  </SectionState>
</template>
