<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatMonthKey } from '@/shared/lib/format'
import { MonthPicker } from '@/shared/ui/month-picker'
import { SectionState } from '@/shared/ui/section-state'

import { FIRST_MONTH } from '../../lib/budget-month'
import { type CompareRow, compareMonths } from '../../lib/month-compare'
import { monthTitle } from '../../lib/month-title'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/**
 * R6 «Сравнить месяцы»: two months picked with the project's month picker (A — the month before the anchor, B — the
 * anchor until one is picked) and, under them, the mandatory and non-mandatory totals then the categories of either
 * month: A, B and the difference B − A (`lib/month-compare.ts`).
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const categories = useCategories()
const compare = computed(() => props.screen.compare)
const sides = ['first', 'second'] as const
const pickers = computed(() =>
  sides.map((side) => {
    const month = compare.value[side].value
    return { side, month, label: monthTitle(month), short: formatMonthKey(month, { month: 'short' }) }
  }),
)
const queries = computed(() => {
  const all = props.screen.queries
  return [all.firstCategories, all.firstCashflow, all.secondCategories, all.secondCashflow]
})
const loading = computed(() => queries.value.some((query) => query.isPending.value))
const error = computed(() => queries.value.find((query) => query.error.value)?.error.value ?? null)
const retry = () => {
  for (const query of queries.value) void query.refetch()
}
const rows = computed(() => compareMonths(compare.value.firstReports.value, compare.value.secondReports.value))
const currency = computed(() => {
  const reports = [compare.value.firstReports.value, compare.value.secondReports.value]
  return reports.map((month) => month.cashflow?.meta.currency ?? month.categories?.meta.currency).find(Boolean) ?? ''
})
const nameOf = (row: CompareRow) =>
  row.kind === 'total' ? t(`budgetReview.mid.compare.total.${row.key}`) : categoryKeyLabel(row.key, categories.data.value, t)
const GRID = 'grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-3'
</script>

<template>
  <BudgetBlock :title="t('budgetReview.compare.title')" data-review-compare data-tour="review-compare">
    <div class="grid min-w-0 grid-cols-2 gap-2" data-compare-pickers>
      <div
        v-for="picker in pickers"
        :key="picker.side"
        class="flex min-w-0 justify-center rounded-lg border border-border"
        :data-compare-picker="picker.side"
      >
        <MonthPicker
          :model-value="picker.month"
          :label="picker.label"
          :title="t(`budgetReview.mid.compare.pick.${picker.side}`)"
          :min="FIRST_MONTH"
          :max="props.screen.now"
          @update:model-value="(month: string) => compare.pick(picker.side, month)"
        />
      </div>
    </div>
    <SectionState :loading="loading" :error="error" skeleton="list" :rows="5" compact @retry="retry">
      <div class="grid min-w-0" data-compare-table>
        <div :class="GRID" class="pb-1 text-xs text-muted-foreground" aria-hidden="true">
          <span />
          <span v-for="picker in pickers" :key="picker.side" class="text-right">{{ picker.short }}</span>
          <span class="text-right">{{ t('budgetReview.mid.compare.diff') }}</span>
        </div>
        <ul class="grid min-w-0 divide-y divide-border border-t border-border">
          <li
            v-for="row in rows"
            :key="`${row.kind}:${row.key}`"
            :class="[GRID, 'min-h-10 py-1.5 text-sm', row.kind === 'total' && 'font-medium']"
            :data-compare-row="row.key"
            :data-compare-kind="row.kind"
          >
            <span class="truncate">{{ nameOf(row) }}</span>
            <Money class="text-right text-muted-foreground" :amount="row.first" :currency="currency" :decimals="0" />
            <Money class="text-right" :amount="row.second" :currency="currency" :decimals="0" />
            <Money
              class="text-right"
              :class="row.diff > 0 ? 'text-destructive' : row.diff < 0 ? 'text-success' : 'text-muted-foreground'"
              :amount="row.diff"
              :currency="currency"
              :decimals="0"
              signed
              data-compare-diff
            />
          </li>
        </ul>
      </div>
    </SectionState>
  </BudgetBlock>
</template>
