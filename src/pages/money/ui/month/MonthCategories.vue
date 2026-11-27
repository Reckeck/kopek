<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCategories } from '@/shared/api/queries'

import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { ownLimitOf, subcategoryTree } from '../../lib/subcategory-view'
import { useMonthSubcategories } from '../../model/use-month-subcategories'
import type { MonthView } from '../../model/use-month-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'
import BudgetPaceRow from './BudgetPaceRow.vue'

/**
 * «Категории» (boards 439638, 439319): each limit with what is spent, the pace bar and what is left. «Лимиты ›» goes
 * to the plan on a desktop; on a phone, whose plan draws no limits, it asks for them here (`limits`).
 */
const props = defineProps<{ view: MonthView }>()
const emit = defineEmits<{ limits: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()

/** Subcategories (board 523846): a parent's row folds them out; a subcategory's own limit shows inside its parent. */
const categories = useCategories()
const categoryOf = (budget: Budget) =>
  typeof budget.target === 'object' && 'category' in budget.target ? budget.target.category : null
const parentOf = (key: string | null) => (key ? (categories.data.value?.find((entry) => entry.key === key)?.parent ?? null) : null)
const currency = computed(() => props.view.rows.value[0]?.budget.currency ?? null)
const subcategories = useMonthSubcategories(() => props.view.drawnMonth.value, currency)
const rows = computed(() => {
  const all = props.view.rows.value
  const shown = new Set(all.map((row) => categoryOf(row.budget)))
  return all.filter((row) => {
    const parent = parentOf(categoryOf(row.budget))
    return !(parent && shown.has(parent))
  })
})
/** A parent's subcategories land with the rows, not after them (rule 17: nothing shifts while loading). */
const hasParents = computed(() =>
  rows.value.some((row) => categories.data.value?.some((entry) => entry.parent === categoryOf(row.budget))),
)
const loading = computed(
  () => props.view.rowsLoading.value || categories.isPending.value || (hasParents.value && subcategories.report.isPending.value),
)
const treeOf = (budget: Budget) => {
  const key = categoryOf(budget)
  return key ? subcategoryTree(subcategories.data.value, key, (child) => ownLimitOf(props.view.rows.value, child)) : null
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="budget-categories">
    <BudgetCardHeader
      :title="t('budgetScreen.categories')"
      :link="t('budgetScreen.limits')"
      :to="isPhone ? undefined : { name: 'money-plan', query: props.view.shown.query.value }"
      @action="emit('limits')"
    />
    <SectionState
      :loading="loading"
      :error="props.view.rowsError.value"
      :empty="!loading && !props.view.rows.value.length"
      :empty-title="t('budgetScreen.noLimits')"
      :rows="4"
      @retry="props.view.refetch()"
    >
      <div class="divide-y divide-border">
        <BudgetPaceRow
          v-for="row in rows"
          :key="row.budget.id"
          :budget="row.budget"
          :status="row.status"
          :name="row.name"
          :pace="props.view.monthGone.value"
          :month="props.view.shown.query.value.month"
          :tree="treeOf(row.budget)"
          :tree-month="props.view.drawnMonth.value"
          :tree-currency="subcategories.data.value?.meta.currency"
        />
      </div>
    </SectionState>
  </Card>
</template>
