<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatPct } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'
import { Sparkline } from '@/shared/ui/sparkline'
import { Tabs } from '@/shared/ui/tabs'

import type { CategoryTrend } from '../../lib/category-trend'
import type { ReportsScreen } from '../../model/use-reports'
import ReportSkipped from './ReportSkipped.vue'

/**
 * «Категории» (budget rework W6, chart Q6) — what grows over time. A row per spending category, the growing ones
 * first: its months as a small line, how it moves (percent a month over the last six finished months, «разово» when
 * one month holds over half) and the shown month against the usual one — or against the month before («Сравнить»,
 * what the «Сравнить» report was for). A row selects its category: the page's panel lists its operations over the
 * report's months and leads to the category's own page.
 */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const categories = useCategories()
const currency = computed(() => props.screen.currency.value)
const rows = computed(() => props.screen.categories.value)
const against = ref<'usual' | 'previous'>('usual')
/** The shown month still runs: its sum is partial, so the line stops before it and the column says so. */
const running = computed(() => props.screen.budget.isCurrent.value)
const lineOf = (row: CategoryTrend) => (running.value ? row.cells.slice(0, -1) : row.cells)
const baseHead = computed(() => t(`budgetReports.categories.col.${against.value}${running.value ? 'Running' : ''}`))
const ways = computed(() => [
  { value: 'usual', label: t('budgetReports.categories.usual') },
  { value: 'previous', label: t('budgetReports.categories.previous') },
])
const name = (key: string) => categoryKeyLabel(key, categories.data.value, t)
const pickedKey = computed(() => {
  const pick = props.screen.selection.value
  return pick?.kind === 'category' ? pick.key : null
})
const baseOf = (row: CategoryTrend) => (against.value === 'usual' ? row.usual : row.previous)
const trendText = (row: CategoryTrend) =>
  row.trend.pct === null
    ? t(`budgetReports.categories.trend.${row.trend.kind}`)
    : t(`budgetReports.categories.trend.${row.trend.kind}`, { pct: formatPct(Math.abs(row.trend.pct), { decimals: 0 }) })
const TREND_TONE = { up: 'text-destructive', down: 'text-success', flat: 'text-muted-foreground', one_off: 'text-muted-foreground', none: 'text-muted-foreground' } as const
const GRID = 'grid grid-cols-[minmax(0,1fr)_4.5rem_auto] items-center gap-x-3 gap-y-0.5 md:grid-cols-[minmax(0,1.2fr)_minmax(5rem,1fr)_9rem_minmax(11rem,auto)]'
</script>

<template>
  <SectionState
    :loading="props.screen.queries.categories.isPending.value"
    :error="props.screen.queries.categories.error.value"
    :empty="!rows.length"
    :empty-title="t('budgetReports.empty')"
    skeleton="report"
    @retry="props.screen.queries.categories.refetch()"
  >
    <Card class="grid gap-3" data-report-categories>
      <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p class="min-w-0 text-sm font-medium">
          {{ t('budgetReports.categories.title') }}
          <span class="font-normal text-muted-foreground">· {{ t(`reportBasis.${props.screen.basis.value}`).toLowerCase() }}</span>
        </p>
        <Tabs v-model="against" :tabs="ways" look="segmented" :aria-label="t('budgetReports.categories.compare')" data-categories-against />
      </div>
      <div :class="GRID" class="border-b border-border pb-2 text-xs text-muted-foreground max-md:hidden" aria-hidden="true">
        <span>{{ t('budgetReports.categories.col.name') }}</span>
        <span>{{ t('budgetReports.categories.col.months', { count: rows[0] ? lineOf(rows[0]).length : 0 }) }}</span>
        <span>{{ t('budgetReports.categories.col.trend') }}</span>
        <span class="text-right" data-trend-base>{{ baseHead }}</span>
      </div>
      <ul class="grid divide-y divide-border" data-report-trends>
        <li v-for="row in rows" :key="row.key" :data-trend-row="row.key" :data-trend="row.trend.kind">
          <Button
            variant="row"
            :class="[GRID, 'h-auto min-h-12 w-full rounded-md px-0 py-2 text-left text-sm font-normal whitespace-normal', row.key === pickedKey && 'bg-accent']"
            :aria-pressed="row.key === pickedKey"
            data-trend-pick
            @click="props.screen.pickCategory(row.key)"
          >
            <span class="grid min-w-0">
              <span class="truncate font-medium">{{ name(row.key) }}</span>
              <span class="truncate text-xs text-muted-foreground">{{ t(`budgetReports.categories.group.${row.group}`) }}</span>
            </span>
            <Sparkline :values="lineOf(row)" :tone="row.trend.kind === 'up' ? 'over' : 'actual'" class="h-7 max-md:row-span-2" />
            <span class="text-xs tabular-nums max-md:col-start-3 max-md:text-right" :class="TREND_TONE[row.trend.kind]" data-trend-text>{{ trendText(row) }}</span>
            <span class="text-right tabular-nums max-md:col-span-2 max-md:col-start-1 max-md:row-start-2 max-md:text-left max-md:text-xs" data-trend-now>
              <Money class="font-medium" :amount="row.current" :currency="currency" :decimals="0" />
              <span class="text-muted-foreground">
                /
                <Money v-if="baseOf(row) !== null" :amount="baseOf(row)" :currency="currency" :decimals="0" />
                <template v-else>—</template>
              </span>
            </span>
          </Button>
        </li>
      </ul>
      <p class="text-xs text-muted-foreground" data-trend-hint>{{ t('budgetReports.categories.hint') }}</p>
      <ReportSkipped :count="props.screen.skipped.value" :from="props.screen.first.value" :to="props.screen.month.value" />
    </Card>
  </SectionState>
</template>
