<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useIsPhone } from '@/shared/lib/phone'
import { ChartLegend, type ChartLegendItem } from '@/shared/ui/chart-legend'
import { SectionState } from '@/shared/ui/section-state'

import { monthQuery } from '../../lib/budget-month'
import { reviewMonths } from '../../lib/review-figures'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'
import ReviewMonthColumn from './ReviewMonthColumn.vue'
import ReviewMonthRow from './ReviewMonthRow.vue'

/**
 * R3 «Доходы и расходы по месяцам»: a row per month (`screen.monthsFlow`, `lib/review-figures.ts`), all bars on one
 * scale; a wide block draws a column per month instead (container query). A tap opens the month: in the page's panel
 * on a desktop, «Месяц» on a phone.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const router = useRouter()
const phone = useIsPhone()
const query = props.screen.queries.months
const view = computed(() => reviewMonths(props.screen.monthsFlow.value))
const rows = computed(() => view.value?.rows ?? [])
const currency = computed(() => props.screen.monthsFlow.value?.meta.currency ?? '')
const legend = computed((): ChartLegendItem[] => [
  { label: t('budgetReview.top.months.income'), tone: 'income' },
  { label: t('budgetReview.top.months.mandatory'), tone: 'actual' },
  { label: t('budgetReview.top.months.flexible'), tone: 'reference' },
])
const partialLabel = computed(() => t('budgetReview.top.months.partial'))

const selection = props.screen.panel.selection
const picked = (key: string) => selection.value?.kind === 'month' && selection.value.month === key
function open(key: string) {
  if (phone.value) void router.push({ name: 'money', query: monthQuery(key, props.screen.now) })
  else props.screen.pickMonth(key)
}
</script>

<template>
  <BudgetBlock :title="t('budgetReview.months.title')" data-review-months data-tour="review-months">
    <SectionState :error="query.error.value" :loading="!view && query.isPending.value" skeleton="list" compact @retry="query.refetch()">
      <template v-if="rows.length">
        <ChartLegend :items="legend" />
        <ul class="grid min-w-0 @3xl:hidden" data-review-months-rows>
          <ReviewMonthRow
            v-for="row in rows"
            :key="row.label"
            :row="row"
            :currency="currency"
            :picked="picked(row.label)"
            :partial-label="partialLabel"
            @open="open(row.label)"
          />
        </ul>
        <ul class="hidden min-w-0 gap-1 @3xl:flex" data-review-months-columns>
          <ReviewMonthColumn
            v-for="row in rows"
            :key="row.label"
            :row="row"
            :currency="currency"
            :picked="picked(row.label)"
            :partial-label="partialLabel"
            @open="open(row.label)"
          />
        </ul>
      </template>
      <p v-else class="text-sm text-muted-foreground" data-review-months-none>{{ t('budgetReview.top.months.none') }}</p>
    </SectionState>
  </BudgetBlock>
</template>
