<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey, formatMoney } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ChartLegend } from '@/shared/ui/chart-legend'
import { LinesChart } from '@/shared/ui/lines-chart'
import { SectionState } from '@/shared/ui/section-state'

import { dayTicks } from '../../lib/reports-view'
import type { ReportsScreen } from '../../model/use-reports'

/**
 * «Сравнить»: the month's spending piled up day by day (solid) against the month before (dashed), with what the month
 * has spent so far and how far that is from the other month's same day.
 */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const view = computed(() => props.screen.compare.value)
const currency = computed(() => props.screen.currency.value)
const nameOf = (key: string) => formatMonthKey(key, { month: 'long' })
const month = computed(() => nameOf(props.screen.month.value))
const previous = computed(() => nameOf(props.screen.previous.value))
const loading = computed(() => props.screen.queries.compare.isPending.value || props.screen.queries.before.isPending.value)
const failure = computed(() => props.screen.queries.compare.error.value ?? props.screen.queries.before.error.value)
const series = computed(() => [
  { key: 'previous', label: previous.value, values: view.value?.previous ?? [], tone: 'reference' as const, dashed: true },
  { key: 'current', label: month.value, values: view.value?.current ?? [], tone: 'actual' as const },
])
const length = computed(() => view.value?.previous.length ?? 0)
const ticks = computed(() => dayTicks(length.value).map((index) => ({ index, text: String(index + 1) })))
const dateOf = (index: number) => `${props.screen.month.value}-${String(index + 1).padStart(2, '0')}T12:00:00`
const legend = computed(() => [
  { label: month.value, tone: 'actual' as const, line: true },
  { label: previous.value, tone: 'reference' as const, dashed: true },
])
const gap = computed(() => view.value?.atToday ?? null)
const readoutValue = (value: number) => formatMoney(value, { currency: currency.value, decimals: 0 })
const summary = computed(() =>
  t('budgetReports.compare.summary', {
    month: month.value,
    amount: formatMoney(gap.value?.current ?? 0, { currency: currency.value, decimals: 0 }),
    previous: previous.value,
    previousAmount: formatMoney(gap.value?.previous ?? 0, { currency: currency.value, decimals: 0 }),
  }),
)
const restIndex = computed(() => view.value?.todayIndex ?? (view.value?.atToday ? length.value - 1 : null))
const todayDate = computed(() => (restIndex.value === null ? '' : formatDayMonth(dateOf(restIndex.value))))
</script>

<template>
  <SectionState
    :loading="loading"
    :error="failure"
    :empty="!view?.hasData"
    :empty-title="t('budgetReports.empty')"
    skeleton="report"
    @retry="props.screen.queries.compare.refetch()"
  >
    <Card class="grid gap-3" data-report-compare>
      <p class="text-sm font-medium">{{ t('budgetReports.compare.title') }}</p>
      <!-- money: plain — the chart's spoken summary for a screen reader, not a figure on the page -->
      <LinesChart
        :series="series"
        :ticks="ticks"
        :rest-index="restIndex"
        :heading-of="(index: number) => t('budgetReports.compare.day', { day: index + 1 })"
        :value-text="readoutValue"
        :alt="summary"
      />
      <ChartLegend :items="legend" />
      <p v-if="gap" class="text-sm" data-compare-today>
        {{ t('budgetReports.compare.atToday', { date: todayDate }) }}
        <Money :amount="gap.current" :currency="currency" :decimals="0" />
        <span class="text-muted-foreground">
          ·
          <template v-if="gap.diff === 0">{{ t('budgetReports.compare.same', { month: previous }) }}</template>
          <i18n-t v-else :keypath="gap.diff > 0 ? 'budgetReports.compare.more' : 'budgetReports.compare.less'" tag="span">
            <template #amount><Money :amount="Math.abs(gap.diff)" :currency="currency" :decimals="0" /></template>
            <template #month>{{ previous }}</template>
          </i18n-t>
        </span>
      </p>
    </Card>
  </SectionState>
</template>
